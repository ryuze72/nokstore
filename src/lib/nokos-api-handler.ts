import { NextRequest, NextResponse } from "next/server";
import * as supplier from "@/lib/supplier";
import { getSessionUser } from "@/lib/session";
import { debitUser, creditUser, getUser } from "@/lib/users";
import {
  createOrder,
  findOrderByActivation,
  updateOrderByActivation,
  listOrdersByUser,
  isOtpReceived,
  logOrder,
} from "@/lib/orders";
import { createDeposit, listDepositsByUser, getDepositConfig } from "@/lib/deposits";
import { createReport } from "@/lib/reports";
import { loadSettings } from "@/lib/settings";

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (/CANCEL_TOO_EARLY|too early|tunggu 5 menit|minimum-cancel|cancel window|invalid json|deserialize|missing field/i.test(e)) {
    return "Tunggu 5 menit untuk membatalkan";
  }
  return e || "Gagal";
}

export async function handleNokosApi(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    if (!action) {
      return NextResponse.json({ success: false, error: "action wajib" }, { status: 400 });
    }

    const sessionUser = await getSessionUser(req);
    let result: Record<string, unknown> = { success: false, error: "Unknown action" };

    switch (action) {
      case "getServices": {
        result = await supplier.supplierGetServices();
        break;
      }
      case "getCountries": {
        result = await supplier.supplierGetCountries();
        break;
      }
      case "getPrices": {
        await loadSettings();
        result = await supplier.supplierGetPrices(
          body.service,
          body.country != null ? Number(body.country) : undefined,
          body.max != null ? Number(body.max) : undefined,
          body.server as "s1" | "s2" | undefined
        );
        break;
      }
      case "getBalance": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        const u = await getUser(sessionUser.id);
        result = {
          success: true,
          data: {
            balance: u?.balance ?? sessionUser.balance ?? 0,
            username: sessionUser.username,
            id: sessionUser.id,
          },
        };
        break;
      }
      case "getNumber": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk membeli nomor" };
          break;
        }
        if (sessionUser.status === "BANNED" || sessionUser.status === "SUSPENDED") {
          result = { success: false, error: "Akun dibatasi" };
          break;
        }
        await loadSettings();
        const estimate = Number(body.estimate_price || body.price || 0);
        const productId = body.product_id ? Number(body.product_id) : undefined;
        const catalogProductId = body.catalog_product_id
          ? Number(body.catalog_product_id)
          : undefined;
        const providerId = body.provider_id ? String(body.provider_id) : undefined;

        const orderRes = await supplier.supplierGetNumber({
          service: String(body.service || "wa"),
          country: body.country != null ? Number(body.country) : undefined,
          estimatePrice: estimate || undefined,
          catalogProductId,
          productId,
          providerId,
          server: body.server as "s1" | "s2" | undefined,
          idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
        });

        if (!orderRes.success) {
          result = {
            success: false,
            error: mapNokosError((orderRes as { error?: string }).error),
          };
          break;
        }

        const orderData = (orderRes as { data: Record<string, unknown> }).data;
        const activationId = String(orderData.activation_id || orderData.id || "");
        const charge = Number(
          orderData.sell_price || orderData.price || estimate || 0
        );

        let usedFree = false;
        let deb: { ok: boolean; balance?: number; error?: string } = { ok: false };
        try {
          // free credit path handled inside debit if available
          deb = await debitUser(sessionUser.id, charge, "buy_number", activationId);
        } catch (e) {
          console.error("[getNumber] debit", e);
          deb = { ok: false, error: "Gagal memotong saldo" };
        }

        if (!deb.ok) {
          // best-effort cancel supplier order if debit fails
          try {
            if (activationId) await supplier.supplierCancel(activationId);
          } catch {
            /* ignore */
          }
          result = {
            success: false,
            error: deb.error || "Saldo tidak cukup",
          };
          break;
        }

        const phone = String(orderData.phone || "").replace(/^\+/, "");
        let storeOrderId: string | undefined;
        try {
          const saved = await createOrder({
            userId: sessionUser.id,
            username: sessionUser.username,
            service: String(body.service || "wa"),
            country: body.country ? Number(body.country) : 7,
            phone,
            activationId,
            price: charge,
            status: "WAIT_CODE",
          });
          storeOrderId = saved?.id;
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
            price: charge,
            status: "WAIT_CODE",
          });
        } catch {
          /* ignore */
        }
        result = {
          success: true,
          data: {
            ...orderData,
            phone,
            activation_id: activationId,
            sell_price: charge,
            wallet: deb.balance ?? 0,
            order_id: storeOrderId,
            supplier: String(orderData.supplier || "smscode"),
            free_event: usedFree || false,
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
      case "getDepositConfig": {
        result = await getDepositConfig();
        break;
      }
      case "createDeposit": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        result = await createDeposit(sessionUser, Number(body.amount || 0));
        break;
      }
      case "listMyDeposits": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        result = await listDepositsByUser(sessionUser.id, body.limit ? Number(body.limit) : 50);
        break;
      }
      case "checkDeposit": {
        result = { success: false, error: "Gunakan webhook / polling deposit yang tersedia" };
        break;
      }
      case "createReport": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        result = await createReport({
          userId: sessionUser.id,
          username: sessionUser.username,
          whatsapp: String(body.whatsapp || body.phone || ""),
          phone: String(body.phone || body.whatsapp || ""),
          message: String(body.message || ""),
        });
        break;
      }
      default:
        result = { success: false, error: `Action tidak dikenal: ${action}` };
    }

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Server error";
    console.error("[nokos-api]", err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
