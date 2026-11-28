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
import { logDeposit, updateDepositLog } from "@/lib/deposit-log";
import { logOrder, logTopup, logLedger } from "@/lib/riwayat-log";

export const runtime = "nodejs";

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

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    if (!action) {
      return NextResponse.json({ success: false, error: "action wajib" }, { status: 400 });
    }

    const token = tokenOf(req, body);
    const sessionUser = await userFromToken(token);
    let result: unknown;
    const server = ((body.server as string) || "s2") as "s1" | "s2";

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
        result = await nokos.getServices();
        break;
      case "getCountries":
        result = await nokos.getCountries();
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
          return NextResponse.json({ success: false, error: "service wajib" }, { status: 400 });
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
          idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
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
          const d =
            st && typeof st === "object"
              ? (st as { data?: Record<string, unknown> }).data
              : null;
          const code = d && (d.sms_code || d.code || d.otp);
          if (code) {
            await updateOrderByActivation(String(body.id), {
              status: "OTP_SUCCESS",
              otp: String(code),
            });
            try {
              const o = await findOrderByActivation(String(body.id));
              await logOrder({
                userId: o?.userId || sessionUser?.id || "",
                username: o?.username || sessionUser?.username,
                action: "otp",
                orderId: o?.id,
                activationId: String(body.id),
                phone: o?.phone,
                service: o?.service,
                price: o?.price,
                status: "OTP_SUCCESS",
                otp: String(code),
              });
            } catch {
              /* ignore */
            }
          }
        } catch {
          /* ignore */
        }
        break;
      }
      case "setStatus":
        if (!body.id || body.status === undefined) {
          return NextResponse.json({ success: false, error: "id & status wajib" }, { status: 400 });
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
        const stored = await findOrderByActivation(String(body.id));
        if (isOtpReceived(stored)) {
          result = {
            success: false,
            error: "OTP sudah masuk. Order tidak bisa di-refund.",
            refunded: false,
            status: "OTP_SUCCESS",
          };
          break;
        }
        try {
          const live = await nokos.getStatus(body.id as string | number);
          const d = live && live.success ? live.data : null;
          const liveCode = d && (d.code || (d as { otp?: string }).otp);
          if (liveCode) {
            await updateOrderByActivation(String(body.id), {
              status: "OTP_SUCCESS",
              otp: String(liveCode),
            });
            result = {
              success: false,
              error: "OTP sudah masuk. Order tidak bisa di-refund.",
              refunded: false,
              status: "OTP_SUCCESS",
            };
            break;
          }
        } catch {
          /* lanjut */
        }
        const price = Number(body.price || body.refund || 0);
        const cancelRes = await nokos.cancelActivation(body.id as string | number);
        if (!cancelRes.success) {
          result = {
            success: false,
            error:
              cancelRes.error ||
              "Belum bisa dibatalkan, coba lagi beberapa menit",
            refunded: false,
          };
          break;
        }
        let refunded = false;
        let walletBalance: number | undefined;
        if (price > 0) {
          const cr = await creditUser(
            sessionUser.id,
            price,
            "order_refund",
            `refund:${body.id}`
          );
          refunded = Boolean(cr.success);
          if (typeof cr.balance === "number") walletBalance = cr.balance;
          try {
            await logLedger({
              userId: sessionUser.id,
              username: sessionUser.username,
              type: "credit",
              amount: price,
              balanceAfter: cr.balance,
              reason: "order_refund",
              ref: String(body.id),
            });
          } catch {
            /* ignore */
          }
        }
        if (walletBalance == null) {
          const fresh = await getUser(sessionUser.id);
          walletBalance = Number(fresh?.balance ?? sessionUser.balance ?? 0);
        }
        try {
          await updateOrderByActivation(String(body.id), { status: "REFUNDED" });
          await logOrder({
            userId: sessionUser.id,
            username: sessionUser.username,
            action: "refund",
            activationId: String(body.id),
            price,
            status: "REFUNDED",
          });
        } catch {
          /* ignore */
        }
        result = {
          success: true,
          data: { ...(cancelRes.data as object), wallet_balance: walletBalance },
          refunded,
          wallet_balance: walletBalance,
          wallet: walletBalance,
        };
        break;
      }
      case "listMyOrders": {
        if (!sessionUser) {
          return NextResponse.json({ success: false, error: "Login dulu" }, { status: 401 });
        }
        const rows = await listOrdersByUser(sessionUser.id, body.limit ? Number(body.limit) : 50);
        result = { success: true, data: rows, total: rows.length };
        break;
      }
      case "getHistory": {
        if (!sessionUser) {
          return NextResponse.json({ success: false, error: "Login dulu" }, { status: 401 });
        }
        const hist = await listOrdersByUser(
          sessionUser.id,
          body.limit ? Number(body.limit) : 50
        );
        result = {
          success: true,
          data: hist.map((o) => ({
            id: o.activationId || o.id,
            activation_id: o.activationId,
            phone: o.phone,
            service: o.service,
            serviceName: o.serviceName,
            price: o.price,
            status: o.status,
            code: o.otp,
            otp: o.otp,
            created_at: o.createdAt,
            createdAt: o.createdAt,
          })),
          total: hist.length,
          source: "store_user",
        };
        break;
      }
      case "getDepositConfig": {
        const conf = getSettings();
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
          },
        };
        break;
      }
      case "createDeposit": {
        if (!sessionUser) {
          return NextResponse.json(
            { success: false, error: "Login dulu sebelum top up" },
            { status: 401 }
          );
        }
        const conf = getSettings();
        const credit = Number(body.amount);
        if (!credit || credit < conf.minDeposit) {
          return NextResponse.json(
            {
              success: false,
              error: `Nominal minimal Rp${conf.minDeposit.toLocaleString("id-ID")}`,
            },
            { status: 400 }
          );
        }
        if (credit > conf.maxDeposit) {
          return NextResponse.json(
            {
              success: false,
              error: `Nominal maksimal Rp${conf.maxDeposit.toLocaleString("id-ID")}`,
            },
            { status: 400 }
          );
        }

        if (!kipay.isConfigured()) {
          result = {
            success: false,
            error: "Payment gateway belum siap. Set KIPAY_PROJECT_KEY di Vercel.",
          };
          break;
        }

        const note = `nokstore:${sessionUser.id}:${Date.now()}`;
        const dep = await kipay.createTransaction(Math.round(credit), note);
        if (!dep.success || !dep.data) {
          console.error("[createDeposit]", dep.error);
          result = {
            success: false,
            error: dep.error || "Gagal membuat QRIS. Coba lagi.",
          };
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
        if (!body.transaction_id) {
          return NextResponse.json(
            { success: false, error: "transaction_id wajib" },
            { status: 400 }
          );
        }
        const trxId = String(body.transaction_id);
        const st = await kipay.getTransaction(trxId);
        if (!st.success || !st.data) {
          result = {
            success: false,
            error: st.error || "Gagal cek status pembayaran",
          };
          break;
        }

        let credited = 0;
        let already = false;
        let userBalance: number | undefined;
        let bonus = 0;

        if (st.data.status === "paid") {
          const creditBase = Number(
            body.credit_amount || st.data.requested_amount || 0
          );
          const auto = await autoCreditIfPaid(trxId, creditBase);
          credited = auto.credited;
          already = auto.already;
          userBalance = auto.balance;
          bonus = Number(auto.bonus || 0);
          try {
            await logDeposit({
              trxId,
              userId: String(sessionUser?.id || auto.userId || ""),
              username: sessionUser?.username,
              amount: creditBase,
              payAmount: st.data.amount,
              status: "PAID",
              gateway: "kipay",
            });
            await updateDepositLog(trxId, {
              status: "PAID",
              paidAt: new Date().toISOString(),
              payAmount: st.data.amount,
              userId: sessionUser?.id || auto.userId || "",
              username: sessionUser?.username,
              amount: creditBase,
              gateway: "kipay",
            });
            await logTopup({
              userId: sessionUser?.id || auto.userId || "",
              username: sessionUser?.username,
              action: "paid",
              trxId,
              amount: creditBase + bonus,
              status: "PAID",
              gateway: "kipay",
            });
            if (credited > 0) {
              await logLedger({
                userId: sessionUser?.id || auto.userId || "",
                username: sessionUser?.username,
                type: "credit",
                amount: credited,
                balanceAfter: userBalance,
                reason: "deposit",
                ref: trxId,
              });
            }
          } catch (e) {
            console.error("[checkDeposit] log", e);
          }
        }

        result = {
          success: true,
          data: {
            ...st.data,
            credited,
            already_credited: already,
            wallet_balance: userBalance,
            bonus,
          },
        };
        break;
      }
      default:
        return NextResponse.json(
          { success: false, error: "action tidak dikenal" },
          { status: 400 }
        );
    }

    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    const friendly = /fetch failed|ECONNREFUSED|ENOTFOUND/i.test(message)
      ? "Koneksi server gagal. Coba lagi."
      : message;
    console.error("[nokos]", message);
    return NextResponse.json({ success: false, error: friendly }, { status: 500 });
  }
}
