import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as kipay from "@/lib/kipay";
import { getSettings } from "@/lib/settings";
import {
  bindDeposit,
  autoCreditIfPaid,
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
import {
  logDeposit,
  updateDepositLog,
  listDepositsByUser,
} from "@/lib/deposit-log";
import { getPaidDepositTotal } from "@/lib/prio-progress";
import { getPrioAccessForUser } from "@/lib/prio-access";
import { logOrder, logTopup, logLedger } from "@/lib/riwayat-log";

function tokenOf(req: NextRequest, body: Record<string, unknown>) {
  return String(body.token || req.headers.get("x-auth-token") || "");
}

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (/saldo tidak mencukupi|insufficient|balance/i.test(e)) {
    return `Saldo provider Nokos habis. Admin isi Nokos dulu. (${e})`;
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
          result = {
            success: true,
            data: {
              balance: bal,
              wallet: bal,
              username: sessionUser.username,
              logged_in: true,
            },
          };
        } else {
          result = {
            success: true,
            data: { balance: 0, wallet: 0, logged_in: false },
          };
        }
        break;
      }
      case "getServices":
        result = await nokos.getServices(server);
        break;
      case "getCountries":
        result = await nokos.getCountries(
          server,
          body.service ? String(body.service) : undefined
        );
        break;
      case "getPrices": {
        const raw = await nokos.getPrices(
          body.service ? String(body.service) : undefined,
          body.country ? Number(body.country) : undefined,
          server
        );
        if (!raw.success || !raw.data) {
          result = raw;
          break;
        }
        result = {
          success: true,
          data: (raw.data.rows || []).map((r) => ({ ...r, stock: r.count })),
        };
        break;
      }
      case "getAvailability":
        result = await nokos.getAvailability(
          body.country ? Number(body.country) : 6,
          server
        );
        break;
      case "getNumber": {
        if (!sessionUser) {
          return NextResponse.json(
            { success: false, error: "Login dulu sebelum beli nomor" },
            { status: 401 }
          );
        }
        if (!body.service) {
          return NextResponse.json(
            { success: false, error: "service wajib" },
            { status: 400 }
          );
        }
        if (server === "s3") {
          const prio = await getPrioAccessForUser(sessionUser.id);
          if (!prio.open) {
            result = {
              success: false,
              error:
                "Provider Prioritas Noko masih terkunci. Deposit total Rp100.000 atau tunggu hari Jumat.",
            };
            break;
          }
        }
        const fresh = await getUser(sessionUser.id);
        const wallet = Number(fresh?.balance ?? sessionUser.balance ?? 0);
        const estimate = Number(body.estimate_price || body.price || 0);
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
        const order = await nokos.getNumber({
          service: String(body.service),
          country: body.country ? Number(body.country) : 6,
          operator: body.operator ? String(body.operator) : undefined,
          server,
          idempotencyKey: body.idempotencyKey
            ? String(body.idempotencyKey)
            : undefined,
          estimatePrice: estimate > 0 ? estimate : undefined,
        });
        if (!order.success) {
          result = { success: false, error: mapNokosError(order.error) };
          break;
        }
        const charge = Number(
          order.data?.sell_price || order.data?.price || estimate || 0
        );
        if (charge <= 0) {
          try {
            if (order.data?.activation_id) {
              await nokos.cancelActivation(order.data.activation_id);
            }
          } catch {
            /* ignore */
          }
          result = { success: false, error: "Harga order tidak valid" };
          break;
        }
        const deb = await debitUser(sessionUser.id, charge, "order");
        if (!deb.success) {
          try {
            if (order.data?.activation_id) {
              await nokos.cancelActivation(order.data.activation_id);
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
            balanceAfter: deb.balance,
            reason: "order",
          });
        } catch {
          /* ignore */
        }
        const phone = String(order.data?.phone || "").replace(/^\+/, "");
        const activationId = order.data?.activation_id
          ? String(order.data.activation_id)
          : undefined;
        let storeOrderId: string | undefined;
        try {
          const saved = await createOrder({
            userId: sessionUser.id,
            username: sessionUser.username,
            service: String(body.service),
            serviceName: body.serviceName ? String(body.serviceName) : undefined,
            country: body.country ? Number(body.country) : 6,
            phone,
            activationId,
            price: charge,
            status: "WAIT_CODE",
          });
          storeOrderId = saved.id;
          try {
            await logOrder({
              userId: sessionUser.id,
              username: sessionUser.username,
              action: "create",
              orderId: saved.id,
              activationId,
              phone,
              service: String(body.service),
              price: charge,
              status: "WAIT_CODE",
            });
          } catch {
            /* ignore */
          }
        } catch (e) {
          console.error("[getNumber] save order", e);
        }
        result = {
          ...order,
          data: {
            ...order.data,
            phone,
            price: charge,
            wallet_balance: deb.balance,
            charged_from: "user_deposit",
            store_order_id: storeOrderId,
          },
        };
        break;
      }
      case "getStatus": {
        if (!body.id) {
          return NextResponse.json({ success: false, error: "id wajib" }, { status: 400 });
        }
        const st = await nokos.getStatus(body.id as string | number);
        result = st;
        try {
          const d = st && st.success ? st.data : null;
          const code = d && (d.code || d.otp);
          if (code) {
            await updateOrderByActivation(String(body.id), {
              status: "OTP_SUCCESS",
              otp: String(code),
            });
          }
        } catch {
          /* ignore */
        }
        break;
      }
      case "setStatus":
        if (!body.id || body.status === undefined) {
          return NextResponse.json(
            { success: false, error: "id & status wajib" },
            { status: 400 }
          );
        }
        result = await nokos.setStatus(body.id as string | number, Number(body.status));
        break;
      case "cancelActivation": {
        if (!body.id) {
          return NextResponse.json({ success: false, error: "id wajib" }, { status: 400 });
        }
        if (!sessionUser) {
          return NextResponse.json({ success: false, error: "Login dulu" }, { status: 401 });
        }
        const actId = String(body.id);
        const stored = await findOrderByActivation(actId);
        if (!stored) {
          result = { success: false, error: "Order tidak ditemukan. Refund ditolak.", refunded: false };
          break;
        }
        if (String(stored.userId) !== String(sessionUser.id)) {
          result = { success: false, error: "Order bukan milik akun ini.", refunded: false };
          break;
        }
        const st0 = String(stored.status || "").toUpperCase();
        if (isOtpReceived(stored) || st0 === "OTP_SUCCESS" || st0 === "DONE" || st0 === "STATUS_OK") {
          result = { success: false, error: "OTP sudah masuk. Order tidak bisa di-refund.", refunded: false, status: "OTP_SUCCESS" };
          break;
        }
        if (st0 === "REFUNDED" || st0 === "CANCEL" || st0 === "CANCELLED" || st0 === "STATUS_CANCEL") {
          result = { success: false, error: "Order sudah dibatalkan / di-refund sebelumnya.", refunded: false, already: true };
          break;
        }
        if (st0 === "EXPIRED" || st0.includes("EXPIRE") || st0 === "TIMEOUT" || st0 === "NO_CODE") {
          result = { success: false, error: "Waktu order sudah habis. Refund tidak tersedia.", refunded: false, status: "EXPIRED" };
          break;
        }
        const ORDER_WINDOW_MS = 20 * 60 * 1000;
        const createdMs = new Date(stored.createdAt || 0).getTime();
        if (Number.isFinite(createdMs) && createdMs > 0 && Date.now() > createdMs + ORDER_WINDOW_MS) {
          try { await updateOrderByActivation(actId, { status: "EXPIRED" }); } catch { /* ignore */ }
          result = { success: false, error: "Waktu order sudah habis. Refund tidak tersedia.", refunded: false, status: "EXPIRED" };
          break;
        }
        try {
          const live = await nokos.getStatus(actId as string | number);
          const d = live && live.success ? live.data : null;
          const liveCode = d && (d.code || d.otp);
          if (liveCode) {
            await updateOrderByActivation(actId, { status: "OTP_SUCCESS", otp: String(liveCode) });
            result = { success: false, error: "OTP sudah masuk. Order tidak bisa di-refund.", refunded: false, status: "OTP_SUCCESS" };
            break;
          }
          const liveSt = String((d && (d.status || d.status_code)) || "").toUpperCase();
          if (liveSt.includes("EXPIRE") || liveSt.includes("TIMEOUT") || liveSt.includes("CANCEL") || liveSt === "STATUS_CANCEL" || liveSt === "NO_CODE") {
            try { await updateOrderByActivation(actId, { status: "EXPIRED" }); } catch { /* ignore */ }
            result = { success: false, error: "Order sudah kedaluwarsa di supplier. Refund tidak tersedia.", refunded: false, status: "EXPIRED" };
            break;
          }
        } catch { /* lanjut */ }
        const price = Math.max(0, Math.round(Number(stored.price) || 0));
        if (price <= 0) {
          result = { success: false, error: "Harga order tidak valid. Refund ditolak.", refunded: false };
          break;
        }
        const cancelRes = await nokos.cancelActivation(actId as string | number);
        if (!cancelRes.success) {
          const err = String(cancelRes.error || "").toLowerCase();
          if (err.includes("expire") || err.includes("timeout") || err.includes("already") || err.includes("cancel") || err.includes("not found")) {
            try { await updateOrderByActivation(actId, { status: "EXPIRED" }); } catch { /* ignore */ }
            result = { success: false, error: "Order tidak bisa dibatalkan (sudah kedaluwarsa/selesai). Refund ditolak.", refunded: false, status: "EXPIRED" };
            break;
          }
          result = { success: false, error: cancelRes.error || "Belum bisa dibatalkan, coba lagi beberapa menit", refunded: false };
          break;
        }
        const cr = await creditUser(sessionUser.id, price, "order_refund", `refund:${actId}`);
        const refunded = Boolean(cr.success);
        let walletBalance = typeof cr.balance === "number" ? cr.balance : Number((await getUser(sessionUser.id))?.balance ?? sessionUser.balance ?? 0);
        try {
          await updateOrderByActivation(actId, { status: "REFUNDED" });
          await logOrder({ userId: sessionUser.id, username: sessionUser.username, action: "refund", orderId: stored.id, activationId: actId, phone: stored.phone, service: stored.service, price, status: "REFUNDED" });
        } catch { /* ignore */ }
        result = { success: true, data: { ...(cancelRes.data as object), wallet_balance: walletBalance }, refunded, already: Boolean(cr.already), wallet_balance: walletBalance, wallet: walletBalance };
        break;
      }
      case "listMyOrders": {
        if (!sessionUser) return NextResponse.json({ success: false, error: "Login dulu" }, { status: 401 });
        const rows = await listOrdersByUser(sessionUser.id, body.limit ? Number(body.limit) : 50);
        result = { success: true, data: rows, total: rows.length };
        break;
      }
      case "getHistory": {
        if (!sessionUser) return NextResponse.json({ success: false, error: "Login dulu" }, { status: 401 });
        const hist = await listOrdersByUser(sessionUser.id, body.limit ? Number(body.limit) : 50);
        result = { success: true, data: hist.map((o) => ({ id: o.activationId || o.id, activation_id: o.activationId, phone: o.phone, service: o.service, serviceName: o.serviceName, price: o.price, status: o.status, code: o.otp, otp: o.otp, created_at: o.createdAt, createdAt: o.createdAt })), total: hist.length, source: "store_user" };
        break;
      }
      case "listMyDeposits": {
        if (!sessionUser) return NextResponse.json({ success: false, error: "Login dulu" }, { status: 401 });
        const rows = await listDepositsByUser(sessionUser.id, body.limit ? Number(body.limit) : 50);
        const prio = await getPaidDepositTotal(sessionUser.id);
        const acc = await getPrioAccessForUser(sessionUser.id);
        let paidTotal = prio.total;
        if (acc.open && paidTotal < 100000) paidTotal = 100000;
        result = {
          success: true,
          data: rows.map((d) => ({
            id: d.trxId,
            trxId: d.trxId,
            amount: d.amount,
            payAmount: d.payAmount,
            status: d.status,
            gateway: d.gateway,
            createdAt: d.createdAt,
            paidAt: d.paidAt,
          })),
          total: rows.length,
          paidDepositTotal: paidTotal,
          paidDepositCount: prio.count,
          prioOpen: acc.open,
          prioReason: acc.reason,
        };
        break;
      }
      case "getDepositConfig": {
        const conf = getSettings();
        let paidDepositTotal = 0;
        let paidDepositCount = 0;
        let prioOpen = false;
        let prioReason = "locked";
        if (sessionUser) {
          try {
            const prio = await getPaidDepositTotal(sessionUser.id);
            paidDepositTotal = prio.total;
            paidDepositCount = prio.count;
          } catch {
            /* ignore */
          }
          try {
            const acc = await getPrioAccessForUser(sessionUser.id);
            prioOpen = acc.open;
            prioReason = acc.reason;
            if (acc.open && paidDepositTotal < 100000) paidDepositTotal = 100000;
          } catch {
            /* ignore */
          }
        }
        result = {
          success: true,
          data: {
            ...conf,
            markup_pct: conf.markupPct,
            min_amount: conf.minDeposit,
            max_amount: conf.maxDeposit,
            gateway: "kipay",
            note: conf.depositNote,
            logged_in: Boolean(sessionUser),
            wallet: sessionUser?.balance ?? 0,
            auto_credit: true,
            wallet_source: "deposit_only",
            waCs: conf.waCs,
            bonusTiers: conf.bonusTiers,
            referralEnabled: conf.referralEnabled,
            referralBonusPct: conf.referralBonusPct,
            kipay: kipay.publicConfig(),
            paidDepositTotal,
            paidDepositCount,
            prioTarget: 100000,
            prioOpen,
            prioReason,
          },
        };
        break;
      }
      case "createDeposit": {
        if (!sessionUser)
          return NextResponse.json({ success: false, error: "Login dulu sebelum top up" }, { status: 401 });
        const conf = getSettings();
        const credit = Number(body.amount);
        if (!credit || credit < conf.minDeposit)
          return NextResponse.json(
            { success: false, error: `Nominal minimal Rp${conf.minDeposit.toLocaleString("id-ID")}` },
            { status: 400 }
          );
        if (credit > conf.maxDeposit)
          return NextResponse.json(
            { success: false, error: `Nominal maksimal Rp${conf.maxDeposit.toLocaleString("id-ID")}` },
            { status: 400 }
          );
        if (!kipay.isConfigured()) {
          result = { success: false, error: "Payment gateway belum siap. Set KIPAY_PROJECT_KEY di Vercel." };
          break;
        }
        const note = `nokstore:${sessionUser.id}:${Date.now()}`;
        const dep = await kipay.createTransaction(Math.round(credit), note);
        if (!dep.success || !dep.data) {
          result = { success: false, error: dep.error || "Gagal membuat QRIS. Coba lagi." };
          break;
        }
        const trx = dep.data.trx_id;
        await bindDeposit(trx, sessionUser.id, credit);
        try {
          await logDeposit({
            trxId: trx,
            userId: sessionUser.id,
            username: sessionUser.username,
            amount: credit,
            payAmount: dep.data.amount,
            status: "PENDING",
            gateway: "kipay",
          });
          await logTopup({
            userId: sessionUser.id,
            username: sessionUser.username,
            action: "create",
            trxId: trx,
            amount: credit,
            status: "PENDING",
            gateway: "kipay",
          });
        } catch (e) {
          console.error("[createDeposit] log", e);
        }
        const qrImage = `/api/qris-image?trx=${encodeURIComponent(trx)}`;
        result = {
          success: true,
          data: {
            transaction_id: trx,
            qris_url: qrImage,
            qr_image: qrImage,
            credit_amount: credit,
            pay_amount: dep.data.amount,
            requested_amount: dep.data.requested_amount,
            unique_code: dep.data.unique_code,
            fee_amount: dep.data.fee_amount,
            expires_at: dep.data.expires_at,
            gateway: "kipay",
            user: sessionUser.username,
            auto_credit: true,
          },
        };
        break;
      }
      case "checkDeposit": {
        if (!body.transaction_id)
          return NextResponse.json({ success: false, error: "transaction_id wajib" }, { status: 400 });
        const trxId = String(body.transaction_id);
        const st = await kipay.getTransaction(trxId);
        if (!st.success || !st.data) {
          result = { success: false, error: st.error || "Gagal cek status pembayaran" };
          break;
        }
        let credited = 0;
        let already = false;
        let userBalance: number | undefined;
        let bonus = 0;
        if (st.data.status === "paid") {
          // NEVER trust client amount. Only use amount from KiPay response.
          const gatewayAmount = Number(st.data.requested_amount || st.data.amount || 0);
          if (gatewayAmount <= 0) {
            result = { success: false, error: "Nominal dari payment gateway tidak valid" };
            break;
          }
          const creditBase = gatewayAmount;
          const auto = await autoCreditIfPaid(trxId, creditBase);
          credited = auto.credited;
          already = auto.already;
          userBalance = auto.balance;
          bonus = Number(auto.bonus || 0);
          try {
            await logDeposit({
              trxId,
              userId: String(sessionUser?.id || ""),
              username: String(sessionUser?.username || ""),
              amount: creditBase,
              status: "PAID",
              gateway: "kipay",
            });
            await logTopup({
              userId: String(sessionUser?.id || ""),
              username: String(sessionUser?.username || ""),
              action: "paid",
              trxId,
              amount: creditBase,
              status: "PAID",
              gateway: "kipay",
            });
          } catch (e) {
            console.error("[checkDeposit] log", e);
          }
        }
        result = {
          success: true,
          data: {
            status: st.data.status,
            credited,
            already,
            bonus,
            wallet: userBalance,
            amount: st.data.amount,
            requested_amount: st.data.requested_amount,
            transaction_id: trxId,
          },
        };
        break;
      }
      default:
        return NextResponse.json(
          { success: false, error: `Action tidak dikenal: ${action}` },
          { status: 400 }
        );
    }

    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    console.error("[nokos-api-handler]", message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

