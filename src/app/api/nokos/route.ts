import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as byfast from "@/lib/byfast";
import { applyMarkup, markupAmount, storeMarkupPct } from "@/lib/markup";
import { getSettings } from "@/lib/settings";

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
      case "getBalance":
        result = await nokos.getBalance();
        break;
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
      case "getNumber":
        if (!params.service) {
          return NextResponse.json(
            { success: false, error: "service wajib" },
            { status: 400 }
          );
        }
        result = await nokos.getNumber({
          service: params.service,
          country: params.country ? Number(params.country) : 6,
          operator: params.operator,
          server: params.server || "s2",
          idempotencyKey: params.idempotencyKey,
        });
        break;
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
      case "cancelActivation":
        if (!params.id) {
          return NextResponse.json(
            { success: false, error: "id wajib" },
            { status: 400 }
          );
        }
        result = await nokos.cancelActivation(params.id);
        break;
      case "getHistory":
        result = await nokos.getHistory(
          params.limit ? Number(params.limit) : 20,
          params.offset ? Number(params.offset) : 0,
          params.status
        );
        break;
      case "getDepositConfig": {
        const conf = getSettings();
        const markup = conf.markup_pct;
        result = {
          success: true,
          data: {
            markup_pct: markup,
            min_markup_pct: 0,
            min_amount: conf.min_deposit,
            presets: conf.presets,
            site_name: conf.site_name,
            deposit_note: conf.deposit_note,
            gateway: "byfast",
            example_credit: conf.presets[0] || conf.min_deposit,
            example_pay: applyMarkup(conf.presets[0] || conf.min_deposit, markup),
            example_profit: markupAmount(
              conf.presets[0] || conf.min_deposit,
              markup
            ),
            note: conf.deposit_note,
          },
        };
        break;
      }
      case "createDeposit": {
        const conf = getSettings();
        const credit = Number(params.amount);
        if (!credit || credit < conf.min_deposit) {
          return NextResponse.json(
            {
              success: false,
              error: `amount minimal ${conf.min_deposit}`,
            },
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
        result = {
          success: true,
          data: {
            transaction_id: dep.data!.transaction_id,
            qris_url: dep.data!.qris_url,
            payment_url: dep.data!.payment_url,
            credit_amount: credit,
            pay_amount: dep.data!.pay_amount,
            markup_pct: markup,
            markup_amount: fee,
            expires_at: dep.data!.expires_at,
            gateway: "byfast",
            note: conf.deposit_note,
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
        const st = await byfast.checkStatus(String(params.transaction_id));
        if (!st.success) {
          result = st;
          break;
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
