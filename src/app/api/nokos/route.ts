import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as byfast from "@/lib/byfast";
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
        // Hanya saldo DEPOSIT user di toko — bukan saldo Nokos API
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
        /**
         * User HANYA boleh belanja sebatas saldo deposit di toko.
         * Saldo Nokos 100k tidak menambah daya beli user.
         */
        if (!sessionUser) {
          return NextResponse.json(
            { success: false, error: "Login dulu sebelum beli nomor" },
            { status: 401 }
          );
        }
        if (!body.service) {
          return NextResponse.json({ success: false, error: "service wajib" }, { status: 400 });
        }

        // Ambil saldo terbaru dari store (deposit user)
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

        // Order ke Nokos dulu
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
          // batal nomor kalau harga tidak valid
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

        // Potong HANYA dari saldo deposit user — tidak boleh minus / melebihi deposit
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
        result = await nokos.cancelActivation(body.id as string | number);
        const resObj = result as { success?: boolean };
        // refund kembali ke saldo deposit user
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
        result = {
          success: true,
          data: {
            ...conf,
            markup_pct: conf.markupPct,
            min_amount: conf.minDeposit,
            max_amount: conf.maxDeposit,
            gateway: "byfast",
            note: conf.depositNote,
            logged_in: Boolean(sessionUser),
            wallet: sessionUser?.balance ?? 0,
            auto_credit: true,
            // jelas: saldo user = deposit toko, bukan Nokos
            wallet_source: "deposit_only",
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

        // Deposit user bebas (tidak digantung ke sisa saldo Nokos)
        const markup = storeMarkupPct();
        const fee = markupAmount(credit, markup);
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
