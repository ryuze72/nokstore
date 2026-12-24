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
  return e || "Gagal order nomor";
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
      case "getDepositConfig": {
        const s = await loadSettings();
        result = {
          success: true,
          data: {
            presets: s.presets,
            minDeposit: s.minDeposit,
            maxDeposit: s.maxDeposit,
            depositStep: s.depositStep,
            waCs: s.waCs,
            siteName: s.siteName,
            announcement: s.announcement,
            maintenance: !!s.maintenance,
            maintenanceNote: s.announcement || "",
            depositNote: s.depositNote,
            defaultServer: s.defaultServer,
            prioForceOpen: !!s.prioForceOpen,
            prioForceClose: !!s.prioForceClose,
            prioFridayOpen: s.prioFridayOpen !== false,
            paidDepositTotal: 0,
            eventFreeNokos: isEventActive(),
            eventFreeNokosNote: isEventActive()
              ? "Deposit min Rp10.000 = 1x nokos gratis (1x/akun, s.d. 3 Jan 2027)"
              : undefined,
          },
        };
        break;
      }
      case "getPrices": {
        await loadSettings();
        const raw = await supplier.supplierPrices(
          body.service ? String(body.service) : undefined,
          body.country != null ? Number(body.country) : undefined,
          server === "s1" ? "s1" : "s2"
        );
        if (!raw.success || !raw.data) {
          result = {
            success: false,
            error: (raw as { error?: string }).error || "Gagal harga",
          };
        } else {
          const rows = (raw.data.rows || []).map((r: Record<string, unknown>) => ({
            ...r,
            stock: r.count,
          }));
          result = {
            success: true,
            data: {
              rows,
              countries: (raw.data as { countries?: unknown }).countries,
              markup: raw.data.markup,
              store_markup_pct: raw.data.store_markup_pct,
              usd_idr_rate: raw.data.usd_idr_rate,
            },
            rows,
            markup: raw.data.markup,
            supplier: (raw as { supplier?: string }).supplier,
          };
        }
        break;
      }
      case "getNumber": {
        const curSettings = await loadSettings();
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk beli nomor" };
          break;
        }
        if (sessionUser.status === "BANNED" || sessionUser.status === "SUSPENDED") {
          result = { success: false, error: "Akun ditangguhkan" };
          break;
        }
        const { isMaintViewerUsername } = await import("@/lib/maint-viewer");
        if (curSettings.maintenance && !isMaintViewerUsername(sessionUser.username)) {
          result = { success: false, error: "Toko sedang maintenance. Coba lagi nanti." };
          break;
        }
        const { checkRateLimit } = await import("@/lib/rate-limit");
        const rlOrder = await checkRateLimit(`order:${sessionUser.id}`, 15, 60);
        if (!rlOrder.allowed) {
          result = { success: false, error: "Terlalu banyak order dalam 1 menit. Tunggu sebentar." };
          break;
        }
        const freshU = await getUser(sessionUser.id);
        const wallet = Number(freshU?.balance ?? sessionUser.balance ?? 0);
        const estimate = Number(body.estimate_price || body.price || 0);
        const freeLeftPre = await getFreeNokosCredit(sessionUser.id);
        if (freeLeftPre <= 0) {
          if (estimate > 0 && wallet < estimate) {
            result = {
              success: false,
              error: `Saldo deposit tidak cukup. Saldo kamu Rp${wallet.toLocaleString("id-ID")}, harga Rp${estimate.toLocaleString("id-ID")}. Top up dulu.`,
            };
            break;
          }
          if (wallet <= 0) {
            result = {
              success: false,
              error: "Saldo deposit Rp0. Top up dulu sebelum beli nomor.",
            };
            break;
          }
        }
        const productId = body.product_id
          ? Number(body.product_id)
          : body.provider_id && /^\d+$/.test(String(body.provider_id))
            ? Number(body.provider_id)
            : undefined;
        const order = await supplier.supplierGetNumber({
          service: String(body.service || "wa"),
          country: body.country ? Number(body.country) : 7,
          operator: body.operator ? String(body.operator) : undefined,
          server,
          idempotencyKey: body.idempotencyKey
            ? String(body.idempotencyKey)
            : undefined,
          estimatePrice: estimate > 0 ? estimate : undefined,
          maxPrice: estimate > 0 ? estimate : undefined,
          providerId: body.provider_id ? String(body.provider_id) : undefined,
          quotedPrice: body.quoted_price ? Number(body.quoted_price) : undefined,
          catalogProductId: body.catalog_product_id
            ? Number(body.catalog_product_id)
            : undefined,
          productId,
        });
        if (!order.success) {
          result = { success: false, error: mapNokosError(order.error) };
          break;
        }
        const orderData = (order.data || {}) as Record<string, unknown>;
        const rawActId = orderData.activation_id ?? orderData.id;
        const activationId = rawActId != null ? String(rawActId) : undefined;
        let charge = Number(
          orderData.sell_price || orderData.price || estimate || 0
        );
        if (charge <= 0) {
          try {
            if (activationId) {
              await supplier.supplierCancel(activationId);
            }
          } catch {
            /* ignore */
          }
          result = { success: false, error: "Harga order tidak valid" };
          break;
        }
        let usedFree = false;
        const freeLeft = await getFreeNokosCredit(sessionUser.id);
        if (freeLeft > 0) {
          usedFree = await consumeFreeNokosCredit(sessionUser.id);
          if (usedFree) charge = 0;
        }
        let deb: { success: boolean; balance?: number; error?: string } = {
          success: true,
          balance: wallet,
        };
        if (charge > 0) {
          deb = await debitUser(sessionUser.id, charge, "order");
          if (!deb.success) {
            try {
              if (activationId) {
                await supplier.supplierCancel(activationId);
              }
            } catch {
              /* ignore */
            }
            result = {
              success: false,
              error:
                deb.error ||
                `Saldo deposit tidak cukup (Rp${wallet.toLocaleString("id-ID")}).`,
            };
            break;
          }
          try {
            await logLedger({
              userId: sessionUser.id,
              username: sessionUser.username,
              type: "debit",
              amount: charge,
              balanceAfter: deb.balance ?? wallet,
              reason: "order",
            });
          } catch {
            /* ignore */
          }
        } else if (usedFree) {
          try {
            await logLedger({
              userId: sessionUser.id,
              username: sessionUser.username,
              type: "debit",
              amount: 0,
              balanceAfter: wallet,
              reason: "order_free_event",
            });
          } catch {
            /* ignore */
          }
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
            status: "WAIT",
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
            status: "WAIT",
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
            wallet: deb.balance ?? wallet,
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
      default: {
        if (action === "getHistory" || action === "listMyOrders") {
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
        if (action === "getDeposits" || action === "listDeposits" || action === "listMyDeposits") {
          if (!sessionUser) {
            result = { success: false, error: "Login dulu" };
            break;
          }
          const rows = await listDepositsByUser(
            sessionUser.id,
            body.limit ? Number(body.limit) : 50
          );
          result = { success: true, data: rows, total: rows.length };
          break;
        }
        if (action === "createDeposit") {
          if (!sessionUser) {
            result = { success: false, error: "Login dulu" };
            break;
          }
          const s = await loadSettings();
          const minDep = Math.max(1000, Number(s.minDeposit || 1000));
          const maxDep = Math.max(minDep, Number(s.maxDeposit || 2000000));
          const amount = Math.round(Number(body.amount || 0));
          if (!Number.isFinite(amount) || amount < minDep || amount > maxDep) {
            result = {
              success: false,
              error: `Nominal top up harus antara Rp${minDep.toLocaleString("id-ID")} dan Rp${maxDep.toLocaleString("id-ID")}`,
            };
            break;
          }
          const dep = await kipay.createTransaction(
            amount,
            `Topup ${sessionUser.username}`
          );
          if (dep.success && dep.data?.trx_id) {
            const { bindDeposit } = await import("@/lib/deposits");
            const { logDeposit } = await import("@/lib/deposit-log");
            await bindDeposit(dep.data.trx_id, sessionUser.id, amount);
            await logDeposit({
              trxId: dep.data.trx_id,
              userId: sessionUser.id,
              amount,
              payAmount: dep.data.amount,
              status: "PENDING",
              gateway: "kipay",
              expiresAt: dep.data.expires_at,
            }).catch(() => {});
          }
          result = dep;
          break;
        }
        if (action === "checkDeposit") {
          if (!sessionUser) {
            result = { success: false, error: "Login dulu" };
            break;
          }
          const trxId = String(body.transaction_id || "");
          const st = await kipay.getTransaction(trxId);
          result = st;
          break;
        }
        return NextResponse.json(
          { success: false, error: `Action tidak dikenal: ${action}` },
          { status: 400 }
        );
      }
    }

    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    console.error("[nokos-api-handler]", message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
