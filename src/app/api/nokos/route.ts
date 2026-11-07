import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as byfast from "@/lib/byfast";
import { markupAmount, storeMarkupPct } from "@/lib/markup";
import { getSettings } from "@/lib/settings";
import {
  bindDeposit,
  autoCreditIfPaid,
  availableFloat,
  creditUser,
  debitUser,
  userFromToken,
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
        const nok = await nokos.getBalance();
        const float = await availableFloat();
        if (sessionUser) {
          result = {
            success: true,
            data: {
              balance: sessionUser.balance,
              wallet: sessionUser.balance,
              username: sessionUser.username,
              logged_in: true,
              nokos_balance: nok.success ? nok.data?.balance ?? 0 : 0,
              float_available: float.available,
            },
          };
        } else {
          result = {
            success: true,
            data: {
              balance: 0,
              wallet: 0,
              logged_in: false,
              nokos_balance: nok.success ? nok.data?.balance ?? 0 : 0,
              float_available: float.available,
            },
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
      case "getPrices":
        result = await nokos.getPrices(
          body.service ? String(body.service) : undefined,
          body.country ? Number(body.country) : undefined,
          (body.server as "s1" | "s2") || "s2"
        );
        break;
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

        const nokBal = await nokos.getBalance();
        const nokosAmt = nokBal.success ? Number(nokBal.data?.balance ?? 0) : 0;
        if (nokBal.success && nokosAmt <= 0) {
          result = {
            success: false,
            error: "Saldo provider Nokos = Rp0. Minta admin isi Nokos dulu.",
          };
          break;
        }

        const est = Number(body.estimate_price || body.price || 0);
        if (est > 0 && sessionUser.balance < est) {
          result = {
            success: false,
            error: `Saldo akun tidak cukup (Rp${sessionUser.balance.toLocaleString("id-ID")}). Top up dulu.`,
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

        if (order.data?.price != null) {
          const price = Number(order.data.price);
          const deb = await debitUser(sessionUser.id, price, "order");
          if (!deb.success) {
            try {
              if (order.data.activation_id) {
                await nokos.cancelActivation(order.data.activation_id);
              }
            } catch {
              /* ignore */
            }
            result = { success: false, error: deb.error || "Saldo akun tidak cukup" };
            break;
          }
          result = {
            ...order,
            data: { ...order.data, wallet_balance: deb.balance },
          };
        } else {
          result = order;
        }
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
        result = await nokos.cancelActivation(body.id as string | number);
        const resObj = result as { success?: boolean };
        if (resObj.success && price > 0 && sessionUser) {
          await creditUser(sessionUser.id, price, "order_refund", String(body.id));
        }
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
        const float = await availableFloat();
        const maxByFloat = Math.max(0, float.available);
        const maxDeposit = Math.min(conf.maxDeposit, maxByFloat || conf.maxDeposit);
        result = {
          success: true,
          data: {
            ...conf,
            markup_pct: conf.markupPct,
            min_amount: conf.minDeposit,
            max_amount: maxDeposit,
            max_by_float: maxByFloat,
            nokos_balance: float.nokosBalance,
            user_total_balance: float.userTotal,
            float_available: float.available,
            gateway: "byfast",
            note:
              float.available <= 0
                ? "Stok saldo toko penuh / Nokos habis — deposit ditutup sementara. Admin isi Nokos dulu."
                : conf.depositNote,
            logged_in: Boolean(sessionUser),
            wallet: sessionUser?.balance ?? 0,
            auto_credit: true,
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

        // Batas float: total saldo user + deposit baru tidak boleh > saldo Nokos
        const float = await availableFloat();
        if (credit > float.available) {
          return NextResponse.json(
            {
              success: false,
              error:
                float.available <= 0
                  ? `Deposit ditutup. Saldo Nokos Rp${float.nokosBalance.toLocaleString("id-ID")} sudah terpakai user (total wallet Rp${float.userTotal.toLocaleString("id-ID")}). Admin isi Nokos dulu.`
                  : `Maksimal deposit sekarang Rp${float.available.toLocaleString("id-ID")} (sisa float toko).`,
              data: float,
            },
            { status: 400 }
          );
        }

        const markup = storeMarkupPct();
        const fee = markupAmount(credit, markup);
        // fee minimal 0 — markup bisa 0; ByFast additional_amount
        const dep = await byfast.createQris(credit, Math.max(fee, 0));
        if (!dep.success) {
          result = dep;
          break;
        }
        const trx = dep.data!.transaction_id;
        await bindDeposit(trx, sessionUser.id, credit);
        const qrImage =
          dep.data!.qr_image?.includes("qrserver") ||
          dep.data!.qr_image?.startsWith("/api/")
            ? dep.data!.qr_image
            : `/api/qris-image?trx=${encodeURIComponent(trx)}`;
        result = {
          success: true,
          data: {
            transaction_id: trx,
            qris_url: qrImage,
            qr_image: qrImage,
            payment_url: dep.data!.payment_url,
            credit_amount: credit,
            pay_amount: dep.data!.pay_amount,
            markup_pct: markup,
            markup_amount: fee,
            expires_at: dep.data!.expires_at,
            gateway: "byfast",
            user: sessionUser.username,
            auto_credit: true,
            float_left_after: float.available - credit,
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
        const st = await byfast.checkStatus(trxId);
        if (!st.success) {
          result = st;
          break;
        }

        let credited = 0;
        let already = false;
        let userBalance: number | undefined;

        if (st.data?.status === "paid") {
          const auto = await autoCreditIfPaid(
            trxId,
            Number(body.credit_amount || st.data.amount || 0)
          );
          credited = auto.credited;
          already = auto.already;
          userBalance = auto.balance;
        }

        result = {
          success: true,
          data: {
            transaction_id: st.data!.transaction_id,
            amount: st.data!.amount,
            pay_amount: st.data!.pay_amount,
            status: st.data!.status,
            expires_at: st.data!.expires_at,
            paid_at: st.data!.paid_at,
            gateway: "byfast",
            credited,
            already_credited: already,
            wallet: userBalance ?? sessionUser?.balance,
            auto_credit: true,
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
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
