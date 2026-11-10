import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as kipay from "@/lib/kipay";
import { markupAmount, storeMarkupPct } from "@/lib/markup";
import { getSettings } from "@/lib/settings";
import {
  bindDeposit,
  autoCreditIfPaid,
  creditUser,
  debitUser,
  userFromToken,
  getUser,
} from "@/lib/users";

export const runtime = "nodejs";

function tokenOf(req: NextRequest, body: Record<string, unknown>) {
  return String(body.token || req.headers.get("x-auth-token") || "");
}

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (/saldo tidak mencukupi|insufficient|balance/i.test(e)) {
    return `Saldo provider Nokos habis. Admin isi Nokos dulu. (${e})`;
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
      case "getPrices" {
        const raw = await nokos.getPrices(
          body.service ? String(body.service) : undefined,
          body.country ? Number(body.country) : undefined,
          (body.server as "s1" | "s2") || "s2"
        );
        if (!raw.success || !raw.data) { result = raw; break; }
        result = {
          success: true,
          data: (raw.data.rows || []).map((r) => ({ ...r, stock: r.count })),
        };
        break;
      }
      case "getAvailability":
        result = await nokos.getAvailability(
          body.country ? Number(body.country) : 6,
          (body.server as "s1" | "s2") || "s2"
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
          server: (body.server as "s1" | "s2") || "s2",
          idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : undefined,
        });

        if (!order.success) {
          result = { success: false, error: mapNokosError(order.error) };
          break;
        }

        const price = Number(order.data?.price ?? estimate ?? 0);
        if (price <= 0) {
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

        const deb = await debitUser(sessionUser.id, price, "order");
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

        result = {
          ...order,
          data: {
            ...order.data,
            price,
            wallet_balance: deb.balance,
            charged_from: "user_deposit",
          },
        };
        break;
      }
      case "getStatus":
        if (!body.id) {
          return NextResponse.json({ success: false, error: "id wajib" }, { status: 400 });
        }
        result = await nokos.getStatus(body.id as string | number);
        break;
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
        const price = Number(body.price || body.refund || 0);
        const cancelRes = await nokos.cancelActivation(body.id as string | number);
        if (!cancelRes.success) {
          result = {
            success: false,
            error: cancelRes.error || "Belum bisa dibatalkan, coba lagi beberapa men it",
            refunded: false,
          };
          break;
        }
        let refunded = false;
        if (price > 0 && sessionUser) {
          const cr = await creditUser(sessionUser.id, price, "order_refund", `refund:${body.id}`);
          refunded = Boolean(cr.success);
        }
        result = { success: true, data: cancelRes.data, refunded };
        break;
      }
      case "getHistory":
        result = await nokos.getHistory(
          body.limit ? Number(body.limit) : 20,
          body.offset ? Number(body.offset) : 0,
          body.status ? String(body.status) : undefined
        );
        break;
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
            { success: false, error: `amount minimal ${conf.minDeposit}` },
            { status: 400 }
          );
        }
        if (credit > conf.maxDeposit) {
          return NextResponse.json(
            { success: false, error: `amount maksimal ${conf.maxDeposit}` },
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
          result = { success: false, error: dep.error || "Gagal membuat QRIS. Coba lagi." };
          break;
        }
        const trx = dep.data.trx_id;
        await bindDeposit(trx, sessionUser.id, credit);
        const qrImage = `/api/qris-image?trx=${encodeURIComponent(trx)}`;
        result = {
          success: true,
          data: {
            transaction_id: trx,
            qris_url: qrImage,
            qr_image: qrImage,
            credit_amount: credit,
            pay_amount: dep.data.amount,
            unique_code: dep.data.unique_code,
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
        if (!st.success) {
          result = st;
          break;
        }

        let credited = 0;
        let already = false;
        let userBalance: number | undefined;
        let bonus = 0;

        if (st.data?.status === "paid") {
          const auto = await autoCreditIfPaid(
            trxId,
            Number(body.credit_amount || st.data.amount || 0)
          );
          credited = auto.credited;
          already = auto.already;
          userBalance = auto.balance;
          bonus = Number(auto.bonus || 0);
        }

        result = {
          success: true,
          data: {
            transaction_id: (st.data as {trx_id?: string; transaction_id?: string}).trx_id || (st.data as {transaction_id?: string}).transaction_id,
            amount: st.data!.amount,
            pay_amount: (st.data as {amount?: number; pay_amount?: number}).amount ?? (st.data as {pay_amount?: number}).pay_amount,
            status: st.data!.status,
            expires_at: st.data!.expires_at,
            paid_at: st.data!.paid_at,
            gateway: "kipay",
            credited,
            already_credited: already,
            wallet: userBalance ?? sessionUser?.balance,
            auto_credit: true,
            bonus,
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
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    console.error("[api/nokos]", message);
    const friendly = /fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(message)
      ? "Koneksi ke layanan eksternal gagal. Coba lagi sebentar."
      : message;
    return NextResponse.json({ success: false, error: friendly }, { status: 500 });
  }
}
