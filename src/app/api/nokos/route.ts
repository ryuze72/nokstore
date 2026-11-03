import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import { applyMarkup, markupAmount, storeMarkupPct } from "@/lib/markup";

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
        const markup = storeMarkupPct();
        result = {
          success: true,
          data: {
            markup_pct: markup,
            min_markup_pct: 15,
            min_amount: 10000,
            example_credit: 50000,
            example_pay: applyMarkup(50000, markup),
            example_profit: markupAmount(50000, markup),
          },
        };
        break;
      }
      case "createDeposit": {
        const credit = Number(params.amount);
        if (!credit || credit < 10000) {
          return NextResponse.json(
            { success: false, error: "amount minimal 10000" },
            { status: 400 }
          );
        }
        const markup = storeMarkupPct();
        // Selalu bayar > nominal → profit ke saldo akun Nokos kamu
        const payAmount = applyMarkup(credit, markup);
        const dep = await nokos.createDeposit(payAmount, params.idempotencyKey);
        if (!dep.success) {
          result = dep;
          break;
        }
        const paid = dep.data?.pay_amount ?? payAmount;
        result = {
          success: true,
          data: {
            ...dep.data,
            credit_amount: credit,
            pay_amount: paid,
            markup_pct: markup,
            markup_amount: paid - credit,
            // seluruh nominal QRIS masuk akun Nokos (API key toko)
            note: "Pembayaran penuh masuk saldo akun Nokos toko",
          },
        };
        break;
      }
      case "checkDeposit":
        if (!params.transaction_id) {
          return NextResponse.json(
            { success: false, error: "transaction_id wajib" },
            { status: 400 }
          );
        }
        result = await nokos.checkDeposit(params.transaction_id);
        break;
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
