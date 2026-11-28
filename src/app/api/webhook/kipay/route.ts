import { NextRequest, NextResponse } from "next/server";
import * as kipay from "@/lib/kipay";
import { autoCreditIfPaid, peekDeposit as getDeposit } from "@/lib/users";
import { logDeposit, updateDepositLog } from "@/lib/deposit-log";

export const runtime = "nodejs";

/**
 * KiPay webhook — always re-check status from KiPay before crediting.
 * POST /api/webhook/kipay
 * Pastikan entry log selalu punya userId + status PAID (upsert).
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

    const pending = await getDeposit(trxId);
    const creditBase = Number(
      pending?.amount || st.data.requested_amount || st.data.amount || 0
    );
    const userId = pending?.userId || "";

    const auto = await autoCreditIfPaid(trxId, creditBase);

    // Upsert log deposit agar admin + riwayat user selalu punya baris PAID dengan userId
    try {
      const uid = String(auto.userId || userId || "");
      if (uid) {
        await logDeposit({
          trxId,
          userId: uid,
          amount: creditBase,
          payAmount: st.data.amount,
          status: "PAID",
          gateway: "kipay",
        });
      }
      await updateDepositLog(trxId, {
        status: "PAID",
        paidAt: new Date().toISOString(),
        payAmount: st.data.amount,
        userId: uid || undefined,
        amount: creditBase || undefined,
        gateway: "kipay",
      });
    } catch (e) {
      console.error("[webhook/kipay] logDeposit", e);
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
