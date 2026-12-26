import { NextRequest, NextResponse } from "next/server";
import * as supplier from "@/lib/supplier";
import * as kipay from "@/lib/kipay";
import { getSettings, loadSettings } from "@/lib/settings";
import {
  creditUser,
  debitUser,
  userFromToken,
  getUser,
} from "@/lib/users";
import {
  createOrder,
  listOrdersByUser,
  updateOrderByActivation,
  findOrderByActivation,
  isOtpReceived,
} from "@/lib/orders";
import { listDepositsByUser } from "@/lib/deposit-log";
import { logOrder, logLedger } from "@/lib/riwayat-log";
import {
  consumeFreeNokosCredit,
  getFreeNokosCredit,
  isEventActive,
} from "@/lib/event-free-nokos";

function tokenOf(req: NextRequest, body: Record<string, unknown>) {
  return String(body.token || req.headers.get("x-auth-token") || "");
}

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (/CANCEL_TOO_EARLY|too early|tunggu 5 menit|minimum-cancel|cancel window|invalid json|deserialize|missing field/i.test(e)) {
    return "Tunggu 5 menit untuk membatalkan";
  }
  if (/saldo tidak mencukupi|insufficient|balance/i.test(e)) {
    return `Saldo provider SMSCode/Nokos habis. Admin isi saldo provider dulu. (${e})`;
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(e)) {
    return "Koneksi ke supplier gagal. Coba lagi beberapa saat.";
  }
  return e || "Gagal";
}

export async function postHandler(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    if (!action) {
      return NextResponse.json({ success: false, error: "action wajib" }, { status: 400 });
    }

    const token = tokenOf(req, body);
    const sessionUser = await userFromToken(token);
    let result: unknown;
    const rawServer = String(body.server || "s2").toLowerCase();
    const server = (rawServer === "s1" || rawServer === "s3" ? rawServer : "s2") as
      | "s1"
      | "s2"
      | "s3";

    switch (action) {
      case "getBalance": {
        if (sessionUser) {
          const fresh = await getUser(sessionUser.id);
          const bal = fresh?.balance ?? sessionUser.balance;
          const freeNokos = await getFreeNokosCredit(sessionUser.id);
          result = {
            success: true,
            data: {
              balance: bal,
              wallet: bal,
              username: sessionUser.username,
              logged_in: true,
              freeNokos,
              eventFreeNokosActive: isEventActive(),
            },
          };
        } else {
          result = {
            success: true,
            data: { balance: 0, wallet: 0, logged_in: false, freeNokos: 0 },
          };
        }
        break;
      }
      case "getServices":
        result = await supplier.supplierServices();
        break;
      case "getCountries":
        result = await supplier.supplierCountries();
        break;
      case "getPrices": {
        await loadSettings();
        result = await supplier.supplierGetPrices(
          body.service as string | undefined,
          body.country != null ? Number(body.country) : undefined,
          body.max != null ? Number(body.max) : undefined,
          server === "s3" ? "s2" : server
        );
        break;
      }
      case "getNumber": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk membeli nomor" };
          break;
        }
        await loadSettings();
        const estimate = Number(body.estimate_price || body.price || 0);
        const productId = body.product_id ? Number(body.product_id) : undefined;
        const catalogProductId = body.catalog_product_id
          ? Number(body.catalog_product_id)
          : undefined;
        const providerId = body.provider_id ? String(body.provider_id) : undefined;

        let usedFree = false;
        let charge = estimate;
        const freeLeft = await getFreeNokosCredit(sessionUser.id);
        if (freeLeft > 0 && charge > 0) {
          const consumed = await consumeFreeNokosCredit(sessionUser.id);
          if (consumed) {
            usedFree = true;
            charge = 0;
          }
        }

        if (!usedFree && charge > 0) {
          const deb = await debitUser(sessionUser.id, charge, "buy_number", "pending");
          if (!deb.ok) {
            result = { success: false, error: deb.error || "Saldo tidak cukup" };
            break;
          }
        }

        const orderRes = await supplier.supplierGetNumber({
          service: String(body.service || "wa"),
          country: body.country != null ? Number(body.country) : undefined,
          estimatePrice: estimate || undefined,
          catalogProductId,
          productId,
          providerId,
          server: server === "s3" ? "s2" : server,
          idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
        });

        if (!orderRes.success) {
          if (!usedFree && charge > 0) {
            try {
              await creditUser(sessionUser.id, charge, "refund_buy_fail", "buy_fail");
            } catch {
              /* ignore */
            }
          }
          result = {
            success: false,
            error: mapNokosError((orderRes as { error?: string }).error),
          };
          break;
        }

        const orderData = (orderRes as { data: Record<string, unknown> }).data;
        const activationId = String(orderData.activation_id || orderData.id || "");
        const phone = String(orderData.phone || "").replace(/^\+/, "");
        const finalCharge = usedFree
          ? 0
          : Number(orderData.sell_price || orderData.price || charge || estimate || 0);

        try {
          await createOrder({
            userId: sessionUser.id,
            username: sessionUser.username,
            service: String(body.service || "wa"),
            country: body.country ? Number(body.country) : 7,
            phone,
            activationId,
            price: finalCharge || estimate,
            status: "WAIT_CODE",
          });
        } catch (e) {
          console.error("[getNumber] save order", e);
        }
        try {
          await logOrder({
            userId: sessionUser.id,
            username: sessionUser.username,
            action: "create",
            service: String(body.service || ""),
            phone,
            activationId,
            price: finalCharge || estimate,
            status: "WAIT_CODE",
          });
        } catch {
          /* ignore */
        }

        const fresh = await getUser(sessionUser.id);
        result = {
          success: true,
          data: {
            ...orderData,
            phone,
            activation_id: activationId,
            sell_price: finalCharge || estimate,
            wallet: fresh?.balance ?? 0,
            supplier: String(orderData.supplier || "smscode"),
            free_event: usedFree,
          },
        };
        break;
      }
      case "getStatus": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk cek status OTP" };
          break;
        }
        if (!body.id) {
          result = { success: false, error: "id wajib" };
          break;
        }
        const ownOrder = await findOrderByActivation(String(body.id));
        if (!ownOrder || ownOrder.userId !== sessionUser.id) {
          result = { success: false, error: "Order tidak ditemukan atau bukan milik akun ini" };
          break;
        }
        const st = await supplier.supplierGetStatus(body.id as string | number);
        if (st.success && st.data) {
          const stData = st.data as { otp?: string; code?: string; status?: string };
          const code = stData.otp || stData.code;
          const stRaw = String(stData.status || "").toUpperCase();
          try {
            if (code) {
              await updateOrderByActivation(String(body.id), {
                status: "OK",
                otp: String(code),
              });
            } else if (stRaw === "EXPIRED" || stRaw.includes("EXPIRE")) {
              await updateOrderByActivation(String(body.id), { status: "EXPIRED" });
            } else if (stRaw === "CANCEL" || stRaw === "CANCELLED" || stRaw === "CANCELED") {
              await updateOrderByActivation(String(body.id), { status: "CANCEL" });
            }
          } catch {
            /* ignore */
          }
        }
        result = st;
        break;
      }
      case "cancelActivation":
      case "cancel": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk membatalkan pesanan" };
          break;
        }
        if (!body.id && !body.activation_id) {
          result = { success: false, error: "id wajib" };
          break;
        }
        const actId = String(body.id || body.activation_id);
        const found = await findOrderByActivation(actId);
        if (!found || found.userId !== sessionUser.id) {
          result = { success: false, error: "Order tidak ditemukan atau bukan milik akun ini" };
          break;
        }
        const curStatus = String(found.status || "").toUpperCase();
        if (curStatus === "CANCEL" || curStatus === "CANCELLED" || curStatus === "REFUNDED") {
          result = { success: false, error: "Order sudah dibatalkan sebelumnya" };
          break;
        }
        if (isOtpReceived(found)) {
          result = { success: false, error: "OTP sudah diterima, order tidak dapat dibatalkan" };
          break;
        }
        const cancelRes = await supplier.supplierCancel(actId);
        if (!cancelRes.success) {
          result = {
            success: false,
            error: mapNokosError((cancelRes as { error?: string }).error),
          };
          break;
        }
        try {
          const refund = Number((found as { price?: number }).price || 0);
          if (refund > 0) {
            await creditUser(sessionUser.id, refund, "refund_cancel", actId);
          }
          await updateOrderByActivation(actId, { status: "CANCEL" } as never);
        } catch (e) {
          console.error("[cancel] refund", e);
        }
        result = cancelRes;
        break;
      }
      case "getHistory":
      case "listMyOrders": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        const rows = await listOrdersByUser(
          sessionUser.id,
          body.limit ? Number(body.limit) : 50
        );
        result = { success: true, data: rows, total: rows.length };
        break;
      }
      case "listMyDeposits": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        const deps = await listDepositsByUser(
          sessionUser.id,
          body.limit ? Number(body.limit) : 50
        );
        result = { success: true, data: deps };
        break;
      }
      default:
        result = { success: false, error: `Action tidak dikenal: ${action}` };
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Server error";
    console.error("[nokos-api-handler]", message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
