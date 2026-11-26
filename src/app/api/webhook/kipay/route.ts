import { NextRequest, NextResponse } from "next/server";
import * as kipay from "@/lib/kipay";
import { autoCreditIfPaid } from "@/lib/users";
import { updateDepositLog } from "@/lib/deposit-log";

export const runtime = "nodejs";

/**
 * KiPay webhook — always re-check status from KiPay before crediting.
 * POST /api/webhook/kipay
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const trxId = String(body.trx_id || body.transaction_id || body.id || "");
    if (!trxId) {
      return NextResponse.json({ success: false, error: "trx_id wajib" }, { status: 400 });
    }

    // Optional secret header check
    const secret = process.env.KIPAY_WEBHOOK_SECRET || "";
    if (secret) {
      const hdr =
        req.headers.get("x-kipay-secret") ||
        req.headers.get("x-webhook-secret") ||
        "";
      if (hdr !== secret) {
        return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
      }
    }

    const st = await kipay.getTransaction(trxId);
    if (!st.success || !st.data) {
      console.error("[webhook/kipay] getTransaction failed", trxId, st.error);
      return NextResponse.json({ success: false, error: st.error || "lookup failed" }, { status: 502 });
    }

    if (st.data.status !== "paid") {
      return NextResponse.json({
        success: true,
        status: st.data.status,
        credited: 0,
      });
    }

    // credit_amount stored at bind time; pass requested_amount as credit base
    const auto = await autoCreditIfPaid(trxId, Number(st.data.requested_amount || st.data.amount || 0));

    // Selalu update log deposit agar admin console melihat status PAID
    try {
      await updateDepositLog(trxId, {
        status: "PAID",
        paidAt: new Date().toISOString(),
        payAmount: st.data.amount,
      });
    } catch (e) {
      console.error("[webhook/kipay] updateDepositLog", e);
    }

    return NextResponse.json({
      success: true,
      status: "paid",
      credited: auto.credited,
      already: auto.already,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    console.error("[webhook/kipay]", message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
