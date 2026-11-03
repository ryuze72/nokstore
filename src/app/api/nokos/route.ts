import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as byfast from "@/lib/byfast";
import { markupAmount, storeMarkupPct } from "@/lib/markup";
import { getSettings } from "@/lib/settings";
import {
  creditWallet,
  debitWallet,
  getWalletBalance,
  syncWalletFromByfast,
} from "@/lib/wallet";

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (/saldo tidak mencukupi|insufficient|balance/i.test(e)) {
    return (
      "Saldo provider Nokos habis (bukan saldo toko). " +
      "Isi saldo di nokos.co.id pakai API key yang sama, lalu coba lagi. " +
      `(Detail: ${e})`
    );
  }
  if (/api key|unauthorized|tidak valid/i.test(e)) {
    return "API key Nokos tidak valid. Cek NOKOS_API_KEY di Vercel.";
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

    let result;

    switch (action) {
      case "getBalance": {
        const synced = await syncWalletFromByfast();
        const nok = await nokos.getBalance();
        result = {
          success: true,
          data: {
            balance: synced.balance,
            wallet: synced.balance,
            nokos_balance: nok.success ? nok.data?.balance ?? 0 : 0,
            newly_credited: synced.newly_credited,
            paid_count: synced.paid_count,
          },
        };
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
        if (!params.service) {
          return NextResponse.json(
            { success: false, error: "service wajib" },
            { status: 400 }
          );
        }

        await syncWalletFromByfast();
        const wallet = getWalletBalance();

        // Cek saldo provider Nokos dulu biar error jelas
        const nokBal = await nokos.getBalance();
        const nokosAmt = nokBal.success ? Number(nokBal.data?.balance ?? 0) : 0;
        if (nokBal.success && nokosAmt <= 0) {
          result = {
            success: false,
            error:
              "Saldo provider Nokos = Rp0. Saldo toko kamu (ByFast) tidak otomatis isi Nokos. " +
              "Login nokos.co.id → top up saldo API, baru bisa order nomor.",
            data: { wallet, nokos_balance: nokosAmt },
          };
          break;
        }

        // Estimasi harga dari client (opsional)
        const est = Number(params.estimate_price || params.price || 0);
        if (est > 0 && wallet < est) {
          result = {
            success: false,
            error: `Saldo toko tidak cukup. Saldo ${wallet.toLocaleString("id-ID")}, harga ±${est.toLocaleString("id-ID")}. Top up dulu.`,
            data: { wallet, nokos_balance: nokosAmt },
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
          result = {
            success: false,
            error: mapNokosError(result.error),
            data: { wallet, nokos_balance: nokosAmt },
          };
          break;
        }

        if (result.success && result.data?.price != null) {
          const price = Number(result.data.price);
          if (wallet < price) {
            try {
              if (result.data.activation_id) {
                await nokos.cancelActivation(result.data.activation_id);
              }
            } catch {
              /* ignore */
            }
            result = {
              success: false,
              error: `Saldo toko tidak cukup untuk Rp${price.toLocaleString("id-ID")}. Top up dulu.`,
              data: { wallet, nokos_balance: nokosAmt },
            };
            break;
          }
          const deb = debitWallet(price);
          if (!deb.ok) {
            try {
              if (result.data.activation_id) {
                await nokos.cancelActivation(result.data.activation_id);
              }
            } catch {
              /* ignore */
            }
            result = {
              success: false,
              error: deb.error || "Saldo toko tidak cukup. Top up dulu.",
            };
            break;
          }
          result = {
            ...result,
            data: {
              ...result.data,
              wallet_balance: deb.balance,
              nokos_balance: nokosAmt,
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
        if (result.success && price > 0) {
          creditWallet(`refund-${params.id}`, price);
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
        await syncWalletFromByfast();
        result = {
          success: true,
          data: {
            ...conf,
            markup_pct: conf.markupPct,
            min_amount: conf.minDeposit,
            gateway: "byfast",
            note: conf.depositNote,
            wallet: getWalletBalance(),
          },
        };
        break;
      }
      case "createDeposit": {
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

        let wallet = getWalletBalance();
        let credited = 0;
        let already = false;

        if (st.data?.status === "paid") {
          const creditAmt = Number(
            params.credit_amount || st.data.amount || 0
          );
          const r = creditWallet(trxId, creditAmt);
          credited = r.credited;
          already = r.already;
          wallet = r.balance;
        }

        const synced = await syncWalletFromByfast();
        wallet = synced.balance;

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
            wallet,
            credited,
            already_credited: already,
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
