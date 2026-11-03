import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as byfast from "@/lib/byfast";
import { markupAmount, storeMarkupPct } from "@/lib/markup";
import { getSettings } from "@/lib/settings";
import {
  bindDeposit,
  claimDeposit,
  creditUser,
  debitUser,
  peekDeposit,
  userFromToken,
} from "@/lib/users";

function tokenOf(req: NextRequest, body: Record<string, unknown>) {
  return (
    String(body.token || "") ||
    req.headers.get("x-auth-token") ||
    ""
  );
}

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (/saldo tidak mencukupi|insufficient|balance/i.test(e)) {
    return (
      "Saldo provider Nokos habis. Admin perlu isi saldo di nokos.co.id. " +
      `(${e})`
    );
  }
  return e || "Gagal order nomor";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, ...params } = body;

    if (!action || typeof action !== "string") {
      return NextResponse.json(
        { success: false, error: "action wajib diisi" },
        { status: 400 }
      );
    }

    const token = tokenOf(req, body);
    const sessionUser = userFromToken(token);

    let result;

    switch (action) {
      case "getBalance": {
        if (sessionUser) {
          result = {
            success: true,
            data: {
              balance: sessionUser.balance,
              wallet: sessionUser.balance,
              username: sessionUser.username,
              logged_in: true,
            },
          };
        } else {
          result = {
            success: true,
            data: {
              balance: 0,
              wallet: 0,
              logged_in: false,
              note: "Login dulu untuk lihat saldo akun",
            },
          };
        }
        // always expose nokos for admin awareness on profil
        const nok = await nokos.getBalance();
        result.data.nokos_balance = nok.success ? nok.data?.balance ?? 0 : 0;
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
          params.service,
          params.country ? Number(params.country) : undefined,
          params.server || "s2"
        );
        break;
      case "getAvailability":
        result = await nokos.getAvailability(
          params.country ? Number(params.country) : 6,
          params.server || "s2"
        );
        break;
      case "getNumber": {
        if (!sessionUser) {
          return NextResponse.json(
            { success: false, error: "Login dulu sebelum beli nomor" },
            { status: 401 }
          );
        }
        if (!params.service) {
          return NextResponse.json(
            { success: false, error: "service wajib" },
            { status: 400 }
          );
        }

        const nokBal = await nokos.getBalance();
        const nokosAmt = nokBal.success ? Number(nokBal.data?.balance ?? 0) : 0;
        if (nokBal.success && nokosAmt <= 0) {
          result = {
            success: false,
            error:
              "Saldo provider Nokos = Rp0. Minta admin isi Nokos dulu (menu Admin → Top up Nokos).",
          };
          break;
        }

        const est = Number(params.estimate_price || params.price || 0);
        if (est > 0 && sessionUser.balance < est) {
          result = {
            success: false,
            error: `Saldo akun tidak cukup (Rp${sessionUser.balance.toLocaleString("id-ID")}). Top up dulu.`,
          };
          break;
        }

        result = await nokos.getNumber({
          service: params.service,
          country: params.country ? Number(params.country) : 6,
          operator: params.operator,
          server: params.server || "s2",
          idempotencyKey: params.idempotencyKey,
        });

        if (!result.success) {
          result = { success: false, error: mapNokosError(result.error) };
          break;
        }

        if (result.data?.price != null) {
          const price = Number(result.data.price);
          const deb = debitUser(sessionUser.id, price);
          if (!deb.success) {
            try {
              if (result.data.activation_id) {
                await nokos.cancelActivation(result.data.activation_id);
              }
            } catch {
              /* ignore */
            }
            result = {
              success: false,
              error: deb.error || "Saldo akun tidak cukup",
            };
            break;
          }
          result = {
            ...result,
            data: {
              ...result.data,
              wallet_balance: deb.balance,
            },
          };
        }
        break;
      }
      case "getStatus":
        if (!params.id) {
          return NextResponse.json(
            { success: false, error: "id wajib" },
            { status: 400 }
          );
        }
        result = await nokos.getStatus(params.id);
        break;
      case "setStatus":
        if (!params.id || params.status === undefined) {
          return NextResponse.json(
            { success: false, error: "id & status wajib" },
            { status: 400 }
          );
        }
        result = await nokos.setStatus(params.id, Number(params.status));
        break;
      case "cancelActivation": {
        if (!params.id) {
          return NextResponse.json(
            { success: false, error: "id wajib" },
            { status: 400 }
          );
        }
        const price = Number(params.price || params.refund || 0);
        result = await nokos.cancelActivation(params.id);
        if (result.success && price > 0 && sessionUser) {
          creditUser(sessionUser.id, price, `refund-${params.id}`);
        }
        break;
      }
      case "getHistory":
        result = await nokos.getHistory(
          params.limit ? Number(params.limit) : 20,
          params.offset ? Number(params.offset) : 0,
          params.status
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
            gateway: "byfast",
            note: conf.depositNote,
            logged_in: Boolean(sessionUser),
            wallet: sessionUser?.balance ?? 0,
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
        const credit = Number(params.amount);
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
        const markup = storeMarkupPct();
        const fee = markupAmount(credit, markup);
        const dep = await byfast.createQris(credit, fee);
        if (!dep.success) {
          result = dep;
          break;
        }
        const trx = dep.data!.transaction_id;
        bindDeposit(trx, sessionUser.id, credit);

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
            note: conf.depositNote,
          },
        };
        break;
      }
      case "checkDeposit": {
        if (!params.transaction_id) {
          return NextResponse.json(
            { success: false, error: "transaction_id wajib" },
            { status: 400 }
          );
        }
        const trxId = String(params.transaction_id);
        const st = await byfast.checkStatus(trxId);
        if (!st.success) {
          result = st;
          break;
        }

        let credited = 0;
        let already = false;
        let userBalance: number | undefined;

        if (st.data?.status === "paid") {
          const pending = peekDeposit(trxId);
          const creditAmt = Number(
            pending?.amount ||
              params.credit_amount ||
              st.data.amount ||
              0
          );
          const claimed = claimDeposit(trxId);
          const uid = claimed?.userId || sessionUser?.id;
          if (uid && creditAmt > 0) {
            // anti double: claimDeposit already removed pending; use trx as note once
            const r = creditUser(uid, creditAmt, trxId);
            if (r.success) {
              credited = creditAmt;
              userBalance = r.balance;
            } else {
              already = true;
              userBalance = r.balance;
            }
          } else if (!uid) {
            // paid tapi tidak ketemu user — admin harus kredit manual
            already = false;
          }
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
            needs_admin:
              st.data?.status === "paid" && credited === 0 && !sessionUser,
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
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
