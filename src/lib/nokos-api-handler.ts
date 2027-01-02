import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import * as supplier from "@/lib/supplier";
import * as kipay from "@/lib/kipay";
import { loadSettings } from "@/lib/settings";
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
  isOrderAlreadyRefundedOrCanceled,
} from "@/lib/orders";
import { refundOrderOnce } from "@/lib/order-refund";
import { listDepositsByUser, logDeposit, updateDepositLog } from "@/lib/deposit-log";
import { logOrder, logLedger } from "@/lib/riwayat-log";
import { bindDeposit, autoCreditIfPaid, getDeposit } from "@/lib/deposits";
import {
  consumeFreeNokosCredit,
  restoreFreeNokosCredit,
  getFreeNokosCredit,
  isEventActive,
} from "@/lib/event-free-nokos";
import { isMaintViewerUsername } from "@/lib/maint-viewer";
import { checkRateLimit } from "@/lib/rate-limit";
import { getPrioAccessForUser } from "@/lib/prio-access";
import { getPaidDepositTotal } from "@/lib/prio-progress";
import { createReport } from "@/lib/reports";

function tokenOf(req: NextRequest, body: Record<string, unknown>) {
  return String(body.token || req.headers.get("x-auth-token") || "");
}

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (
    /CANCEL_TOO_EARLY|too early|tunggu 5 menit|minimum-cancel|cancel window|invalid json|deserialize|missing field/i.test(
      e
    )
  ) {
    return "Tunggu 5 menit untuk membatalkan";
  }
  if (/saldo tidak mencukupi|insufficient|balance/i.test(e)) {
    return `Saldo provider SMSCode/Nokos habis. Admin isi saldo provider dulu. (${e})`;
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|network|timeout/i.test(e)) {
    return "Koneksi ke supplier gagal atau lambat. Coba lagi beberapa saat.";
  }
  return e || "Gagal";
}

function canBypassMaint(user: { username?: string; role?: string } | null): boolean {
  if (!user) return false;
  return user.role === "admin" || isMaintViewerUsername(user.username);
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
    const rawServer = String(body.server || "s1").toLowerCase();
    const server = (rawServer === "s2" || rawServer === "s3" ? rawServer : "s1") as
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
              id: sessionUser.id,
              balance: bal,
              wallet: bal,
              username: sessionUser.username,
              phone: fresh?.phone || sessionUser.phone || "",
              whatsapp: fresh?.whatsapp || sessionUser.whatsapp || "",
              role: fresh?.role || sessionUser.role || "user",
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
        result = await supplier.supplierServices(server);
        break;
      case "getCountries":
        result = await supplier.supplierCountries(
          server,
          body.service ? String(body.service) : undefined
        );
        break;
      case "getPrices": {
        await loadSettings();
        const countryNum =
          body.country != null && body.country !== "" && Number.isFinite(Number(body.country))
            ? Number(body.country)
            : undefined;
        const maxNum =
          body.max != null && body.max !== "" && Number.isFinite(Number(body.max))
            ? Number(body.max)
            : undefined;
        const raw = await supplier.supplierPrices(
          body.service ? String(body.service) : undefined,
          countryNum,
          maxNum,
          server
        );
        if (!raw.success || !raw.data) {
          result = {
            success: false,
            error: (raw as { error?: string }).error || "Gagal memuat harga",
          };
        } else {
          const rows = (raw.data.rows || []).map((r) => {
            const rec = r as Record<string, unknown>;
            return {
              ...rec,
              stock: rec.stock ?? rec.count ?? 0,
            };
          });
          result = {
            success: true,
            data: {
              ...raw.data,
              rows,
            },
            rows,
            markup: raw.data.markup,
            supplier: (raw as { supplier?: string }).supplier,
          };
        }
        break;
      }
      case "getNumber": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk membeli nomor" };
          break;
        }
        if (sessionUser.status === "BANNED" || sessionUser.status === "SUSPENDED") {
          result = { success: false, error: "Akun ditangguhkan" };
          break;
        }
        const curSettings = await loadSettings();
        if (curSettings.maintenance && !canBypassMaint(sessionUser)) {
          result = { success: false, error: "Toko sedang maintenance. Coba lagi nanti." };
          break;
        }
        const rlOrder = await checkRateLimit(`order:${sessionUser.id}`, 15, 60);
        if (!rlOrder.allowed) {
          result = {
            success: false,
            error: "Terlalu banyak order dalam 1 menit. Tunggu sebentar.",
          };
          break;
        }
        if (server === "s3") {
          const prio = await getPrioAccessForUser(sessionUser.id);
          if (!prio.open) {
            result = {
              success: false,
              error:
                prio.reason === "force_close"
                  ? "Provider Prioritas Noko ditutup sementara oleh admin."
                  : `Provider Prioritas Noko terkunci. Deposit total Rp${prio.target.toLocaleString("id-ID")} dulu atau tunggu hari Jumat.`,
            };
            break;
          }
        }

        const svcCode = String(body.service || "wa").trim() || "wa";
        const reqCountry =
          body.country != null && body.country !== "" && Number.isFinite(Number(body.country))
            ? Number(body.country)
            : undefined;
        const productId =
          body.product_id && Number(body.product_id) > 0 ? Number(body.product_id) : undefined;
        const catalogProductId =
          body.catalog_product_id && Number(body.catalog_product_id) > 0
            ? Number(body.catalog_product_id)
            : undefined;
        const providerId = body.provider_id ? String(body.provider_id) : undefined;

        // Resolve authoritative server-side price from supplier catalog before debiting
        const quoteRes = await supplier.supplierQuote({
          service: svcCode,
          country: reqCountry,
          server,
          productId,
          catalogProductId,
          providerId,
        });

        let authoritativePrice = 0;
        let resolvedCountry = reqCountry ?? 7;
        let resolvedCountryName: string | undefined = body.countryName
          ? String(body.countryName)
          : undefined;
        let resolvedServiceName: string | undefined = body.serviceName
          ? String(body.serviceName)
          : undefined;
        let resolvedProductId = productId;
        let resolvedCatalogProductId = catalogProductId;

        if (quoteRes.ok) {
          authoritativePrice = Math.max(0, Math.round(Number(quoteRes.quote.sellPrice || 0)));
          resolvedCountry = quoteRes.quote.countryId || resolvedCountry;
          resolvedCountryName = quoteRes.quote.countryName || resolvedCountryName;
          resolvedServiceName = quoteRes.quote.serviceName || resolvedServiceName;
          resolvedProductId = quoteRes.quote.productId || resolvedProductId;
          resolvedCatalogProductId = quoteRes.quote.catalogProductId || resolvedCatalogProductId;
        } else if (quoteRes.error) {
          result = { success: false, error: mapNokosError(quoteRes.error) };
          break;
        }

        const freshPre = await getUser(sessionUser.id);
        const walletPre = Number(freshPre?.balance ?? sessionUser.balance ?? 0);
        const freeLeft = await getFreeNokosCredit(sessionUser.id);

        if (freeLeft <= 0) {
          if (authoritativePrice > 0 && walletPre < authoritativePrice) {
            result = {
              success: false,
              error: `Saldo tidak cukup. Saldo kamu Rp${walletPre.toLocaleString("id-ID")}, harga Rp${authoritativePrice.toLocaleString("id-ID")}. Top up dulu.`,
            };
            break;
          }
          if (walletPre <= 0) {
            result = {
              success: false,
              error: "Saldo Rp0. Top up dulu sebelum beli nomor.",
            };
            break;
          }
        }

        const txRef = `buy_${Date.now().toString(36)}_${randomBytes(6).toString("hex")}`;
        let usedFree = false;
        let debitedAmount = 0;

        if (freeLeft > 0) {
          const consumed = await consumeFreeNokosCredit(sessionUser.id);
          if (consumed) {
            usedFree = true;
          }
        }

        if (!usedFree && authoritativePrice > 0) {
          const deb = await debitUser(sessionUser.id, authoritativePrice, "buy_number");
          if (!deb.success) {
            result = { success: false, error: deb.error || "Saldo tidak cukup" };
            break;
          }
          debitedAmount = authoritativePrice;
        }

        const orderRes = await supplier.supplierGetNumber({
          service: svcCode,
          country: resolvedCountry,
          operator: body.operator ? String(body.operator) : undefined,
          estimatePrice: authoritativePrice || undefined,
          maxPrice: quoteRes.ok ? quoteRes.quote.costIdr : undefined,
          catalogProductId: resolvedCatalogProductId,
          productId: resolvedProductId,
          providerId,
          server,
          idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : txRef,
        });

        if (!orderRes.success) {
          if (usedFree) {
            await restoreFreeNokosCredit(sessionUser.id, txRef).catch(() => {});
          } else if (debitedAmount > 0) {
            try {
              // Unique txRef per failed attempt so refund ALWAYS works (not blocked after 1st failure)
              await creditUser(sessionUser.id, debitedAmount, "refund_buy_fail", txRef);
            } catch (e) {
              console.error("[getNumber] refund_buy_fail", e);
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
        const supplierSell = Math.max(
          0,
          Math.round(Number(orderData.sell_price || orderData.price || authoritativePrice || 0))
        );

        let finalCharge = 0;
        if (usedFree) {
          finalCharge = 0;
        } else {
          const targetCharge = supplierSell > 0 ? supplierSell : debitedAmount;
          if (targetCharge <= 0) {
            // Invalid zero price on paid order: cancel at supplier and refund any pre-debit
            if (activationId) {
              await supplier
                .supplierCancel(activationId, String(orderData.supplier || ""))
                .catch(() => {});
            }
            if (debitedAmount > 0) {
              await creditUser(sessionUser.id, debitedAmount, "refund_buy_fail", txRef).catch(
                () => {}
              );
            }
            result = { success: false, error: "Harga order tidak valid" };
            break;
          }
          if (debitedAmount === 0) {
            // Fallback supplier without pre-quote: debit now; cancel if insufficient
            const deb = await debitUser(sessionUser.id, targetCharge, "buy_number");
            if (!deb.success) {
              if (activationId) {
                await supplier
                  .supplierCancel(activationId, String(orderData.supplier || ""))
                  .catch(() => {});
              }
              result = {
                success: false,
                error: deb.error || "Saldo tidak cukup untuk menyelesaikan pembelian.",
              };
              break;
            }
            finalCharge = targetCharge;
          } else if (targetCharge < debitedAmount) {
            // Refund any overpayment immediately
            const diff = debitedAmount - targetCharge;
            await creditUser(
              sessionUser.id,
              diff,
              "refund_price_diff",
              `${txRef}:diff`
            ).catch(() => {});
            finalCharge = targetCharge;
          } else if (targetCharge > debitedAmount) {
            const diff = targetCharge - debitedAmount;
            const extra = await debitUser(sessionUser.id, diff, "buy_number_diff");
            finalCharge = extra.success ? targetCharge : debitedAmount;
          } else {
            finalCharge = debitedAmount;
          }
        }

        const expiresAt = String(
          orderData.expires_at || new Date(Date.now() + 20 * 60 * 1000).toISOString()
        );
        const supName = String(orderData.supplier || (server === "s3" ? "nomerin" : "smscode"));

        let savedOrderId: string | undefined;
        try {
          const saved = await createOrder({
            userId: sessionUser.id,
            username: sessionUser.username,
            service: svcCode,
            serviceName: resolvedServiceName || svcCode,
            country: resolvedCountry,
            countryName: resolvedCountryName,
            phone,
            activationId,
            price: finalCharge,
            freeEvent: usedFree,
            supplier: supName,
            expiresAt,
            status: "WAIT_CODE",
          });
          savedOrderId = saved?.id;
        } catch (e) {
          console.error("[getNumber] save order", e);
        }

        const fresh = await getUser(sessionUser.id);
        const nextBal = fresh?.balance ?? 0;
        const nextFreeLeft = await getFreeNokosCredit(sessionUser.id);

        try {
          await logLedger({
            userId: sessionUser.id,
            username: sessionUser.username,
            type: "debit",
            amount: finalCharge,
            balanceAfter: nextBal,
            reason: usedFree ? "order_free_event" : "order",
            ref: activationId,
          });
          await logOrder({
            userId: sessionUser.id,
            username: sessionUser.username,
            action: "create",
            orderId: savedOrderId,
            activationId,
            phone,
            service: svcCode,
            price: finalCharge,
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
            order_id: savedOrderId,
            price: finalCharge,
            sell_price: finalCharge,
            expires_at: expiresAt,
            country: resolvedCountry,
            countryName: resolvedCountryName,
            serviceName: resolvedServiceName || svcCode,
            wallet: nextBal,
            wallet_balance: nextBal,
            supplier: supName,
            free_event: usedFree,
            freeNokos: nextFreeLeft,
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
        const actId = String(body.id);
        const ownOrder = await findOrderByActivation(actId);
        if (!ownOrder || ownOrder.userId !== sessionUser.id) {
          result = { success: false, error: "Order tidak ditemukan atau bukan milik akun ini" };
          break;
        }
        const st = await supplier.supplierGetStatus(actId, ownOrder.supplier);
        if (st.success && st.data) {
          const stData = st.data as { otp?: string; code?: string; status?: string };
          const code = stData.otp || stData.code;
          const stRaw = String(stData.status || "").toUpperCase();
          try {
            if (code) {
              const wasReceived = isOtpReceived(ownOrder);
              await updateOrderByActivation(actId, {
                status: "OTP_SUCCESS",
                otp: String(code),
              });
              if (!wasReceived) {
                await logOrder({
                  userId: sessionUser.id,
                  username: sessionUser.username,
                  action: "otp",
                  orderId: ownOrder.id,
                  activationId: actId,
                  phone: ownOrder.phone,
                  service: ownOrder.service,
                  price: ownOrder.price,
                  status: "OTP_SUCCESS",
                  otp: String(code),
                }).catch(() => {});
              }
            } else if (
              stRaw === "EXPIRED" ||
              stRaw.includes("EXPIRE") ||
              stRaw === "CANCEL" ||
              stRaw === "CANCELLED" ||
              stRaw === "CANCELED" ||
              stRaw === "STATUS_CANCEL"
            ) {
              const nextStatus = stRaw.includes("EXPIRE") ? "EXPIRED" : "CANCEL";
              if (!isOtpReceived(ownOrder) && !isOrderAlreadyRefundedOrCanceled(ownOrder)) {
                const ref = await refundOrderOnce(ownOrder, {
                  nextStatus,
                  actor: "auto_status",
                });
                result = {
                  success: true,
                  data: {
                    ...stData,
                    status: nextStatus,
                    refunded: ref.refunded,
                    free_restored: ref.freeRestored,
                    wallet: ref.balance,
                    wallet_balance: ref.balance,
                  },
                };
                break;
              } else {
                await updateOrderByActivation(actId, { status: nextStatus });
              }
            }
          } catch (e) {
            console.error("[getStatus] sync", e);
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
        if (isOrderAlreadyRefundedOrCanceled(found)) {
          result = { success: false, error: "Order sudah dibatalkan/direfund sebelumnya" };
          break;
        }
        if (isOtpReceived(found)) {
          result = { success: false, error: "OTP sudah diterima, order tidak dapat dibatalkan" };
          break;
        }

        const cancelRes = await supplier.supplierCancel(actId, found.supplier);
        let allowRefund = cancelRes.success;
        let nextStatus: "CANCEL" | "EXPIRED" = "CANCEL";

        if (!cancelRes.success) {
          // Re-check supplier status: if order already expired/canceled without OTP, still auto-refund!
          const live = await supplier
            .supplierGetStatus(actId, found.supplier)
            .catch(() => ({ success: false as const, data: undefined }));
          if (live.success && live.data) {
            const ld = live.data as { otp?: string; code?: string; status?: string };
            const liveOtp = ld.otp || ld.code;
            const liveSt = String(ld.status || "").toUpperCase();
            if (liveOtp) {
              await updateOrderByActivation(actId, {
                status: "OTP_SUCCESS",
                otp: String(liveOtp),
              }).catch(() => {});
              result = {
                success: false,
                error: "OTP sudah diterima, order tidak dapat dibatalkan",
                otp: String(liveOtp),
              };
              break;
            }
            if (
              liveSt === "EXPIRED" ||
              liveSt.includes("EXPIRE") ||
              liveSt === "CANCEL" ||
              liveSt === "CANCELLED" ||
              liveSt === "CANCELED"
            ) {
              allowRefund = true;
              nextStatus = liveSt.includes("EXPIRE") ? "EXPIRED" : "CANCEL";
            }
          }
        }

        if (!allowRefund) {
          result = {
            success: false,
            error: mapNokosError((cancelRes as { error?: string }).error),
          };
          break;
        }

        const ref = await refundOrderOnce(found, {
          nextStatus,
          actor: "user_cancel",
        });
        result = {
          success: true,
          refunded: ref.refunded,
          free_restored: ref.freeRestored,
          wallet: ref.balance,
          wallet_balance: ref.balance,
          data: {
            status: nextStatus,
            refunded: ref.refunded,
            free_restored: ref.freeRestored,
            wallet: ref.balance,
            wallet_balance: ref.balance,
          },
        };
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
      case "getDeposits":
      case "listDeposits":
      case "listMyDeposits": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        const [deps, paidProg] = await Promise.all([
          listDepositsByUser(sessionUser.id, body.limit ? Number(body.limit) : 50),
          getPaidDepositTotal(sessionUser.id).catch(() => ({ total: 0, count: 0 })),
        ]);
        result = {
          success: true,
          data: deps,
          total: deps.length,
          paidDepositTotal: paidProg.total,
        };
        break;
      }
      case "getDepositConfig": {
        const s = await loadSettings();
        let paidDepositTotal = 0;
        if (sessionUser) {
          const prog = await getPaidDepositTotal(sessionUser.id).catch(() => ({
            total: 0,
            count: 0,
          }));
          paidDepositTotal = prog.total;
        }
        result = {
          success: true,
          data: {
            presets: s.presets || [1000, 5000, 10000, 20000, 50000, 100000],
            minDeposit: s.minDeposit ?? 1000,
            maxDeposit: s.maxDeposit ?? 2000000,
            depositStep: s.depositStep ?? 1000,
            waCs: s.waCs,
            siteName: s.siteName,
            announcement: s.announcement,
            maintenance: Boolean(s.maintenance),
            maintenanceNote: s.announcement || "",
            maintenanceMessage: s.announcement || "",
            depositNote: s.depositNote,
            defaultServer: s.defaultServer,
            prioForceOpen: Boolean(s.prioForceOpen),
            prioForceClose: Boolean(s.prioForceClose),
            prioFridayOpen: s.prioFridayOpen !== false,
            paidDepositTotal,
            eventFreeNokos: isEventActive(),
            eventFreeNokosNote: isEventActive()
              ? "Deposit min Rp10.000 = 1x nokos gratis (1x/akun, s.d. 3 Jan 2027)"
              : undefined,
          },
        };
        break;
      }
      case "createDeposit": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk top up" };
          break;
        }
        const s = await loadSettings();
        if (s.maintenance && !canBypassMaint(sessionUser)) {
          result = { success: false, error: "Toko sedang maintenance. Top up sementara ditutup." };
          break;
        }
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
        if (!kipay.isConfigured()) {
          result = {
            success: false,
            error: "Gateway QRIS belum dikonfigurasi (KIPAY_PROJECT_KEY)",
          };
          break;
        }
        const note = `topup:${sessionUser.username || sessionUser.id}:${amount}`;
        const tx = await kipay.createTransaction(amount, note);
        if (!tx.success || !tx.data) {
          result = { success: false, error: tx.error || "Gagal membuat QRIS" };
          break;
        }
        const trxId = String(tx.data.trx_id);
        const payAmount = Number(tx.data.amount || amount);
        const expiresAt =
          tx.data.expires_at || new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
        try {
          await bindDeposit(trxId, sessionUser.id, amount);
        } catch (e) {
          console.error("[createDeposit] bind", e);
        }
        try {
          await logDeposit({
            trxId,
            userId: sessionUser.id,
            username: sessionUser.username,
            amount,
            payAmount,
            status: "PENDING",
            gateway: "kipay",
            expiresAt,
          });
        } catch (e) {
          console.error("[createDeposit] log", e);
        }
        let payload = String(tx.data.qr_payload || "").trim();
        if (!payload) {
          try {
            const st = await kipay.getTransaction(trxId);
            if (st.success && st.data?.qr_payload) {
              payload = String(st.data.qr_payload).trim();
            }
          } catch {
            /* ignore */
          }
        }
        const proxyQr = `/api/qris-image?trx=${encodeURIComponent(trxId)}`;
        const payloadQr = payload
          ? "https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=" +
            encodeURIComponent(payload)
          : "";
        const qrImage = payloadQr || proxyQr;
        result = {
          success: true,
          data: {
            transaction_id: trxId,
            trx_id: trxId,
            amount: payAmount,
            pay_amount: payAmount,
            credit_amount: amount,
            status: "pending",
            expires_at: expiresAt,
            expiresAt,
            qr_image: qrImage,
            qris_url: qrImage,
            qr_url: proxyQr,
            qr_payload: payload,
            payment_url: tx.data.payment_url || kipay.publicPayPageUrl(trxId),
            unique_code: tx.data.unique_code || 0,
            gateway: "kipay",
          },
        };
        break;
      }
      case "checkDeposit": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu" };
          break;
        }
        const trxId = String(body.transaction_id || body.trx_id || body.id || "");
        if (!trxId) {
          result = { success: false, error: "transaction_id wajib" };
          break;
        }
        const pending = await getDeposit(trxId);
        if (pending && pending.userId && pending.userId !== sessionUser.id) {
          result = { success: false, error: "Deposit bukan milik akun ini" };
          break;
        }
        let status = "pending";
        let liveRequestedAmount = 0;
        if (kipay.isConfigured()) {
          const st = await kipay.getTransaction(trxId);
          if (st.success && st.data) {
            status = String(st.data.status || "pending").toLowerCase();
            liveRequestedAmount = Number(st.data.requested_amount || st.data.amount || 0);
          }
        }
        if (status === "paid") {
          // NEVER trust client body.credit_amount — only server-side pending record or KiPay amount
          const trustedAmount = Number(pending?.amount || liveRequestedAmount || 0);
          const credited = await autoCreditIfPaid(trxId, trustedAmount);
          try {
            await updateDepositLog(trxId, {
              status: "PAID",
              paidAt: new Date().toISOString(),
            });
          } catch {
            /* ignore */
          }
          result = {
            success: true,
            data: {
              status: "paid",
              credited: credited.credited,
              already: credited.already,
              balance: credited.balance,
              wallet: credited.balance,
              transaction_id: trxId,
            },
          };
        } else if (status === "expired" || status === "failed" || status === "canceled") {
          try {
            await updateDepositLog(trxId, {
              status: status === "expired" ? "GAGAL_BAYAR" : status.toUpperCase(),
            });
          } catch {
            /* ignore */
          }
          result = { success: true, data: { status, transaction_id: trxId } };
        } else {
          result = {
            success: true,
            data: {
              status: "pending",
              transaction_id: trxId,
              qr_image: `/api/qris-image?trx=${encodeURIComponent(trxId)}`,
            },
          };
        }
        break;
      }
      case "createReport": {
        if (!sessionUser) {
          result = { success: false, error: "Login dulu untuk buat laporan" };
          break;
        }
        const rlRep = await checkRateLimit(`report:${sessionUser.id}`, 5, 600);
        if (!rlRep.allowed) {
          result = {
            success: false,
            error: "Terlalu banyak laporan. Coba lagi beberapa menit.",
          };
          break;
        }
        try {
          const item = await createReport({
            userId: sessionUser.id,
            username: sessionUser.username,
            balance: sessionUser.balance,
            whatsapp: String(body.whatsapp || body.phone || ""),
            message: String(body.message || ""),
            passwordNote: "[disembunyikan]",
          });
          result = {
            success: true,
            data: { id: item.id, createdAt: item.createdAt },
            message: "Laporan terkirim. Admin akan menindaklanjuti.",
          };
        } catch (e) {
          result = {
            success: false,
            error: e instanceof Error ? e.message : "Gagal kirim laporan",
          };
        }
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
