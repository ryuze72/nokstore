import { NextRequest, NextResponse } from "next/server";
import * as kipay from "@/lib/kipay";
import { autoCreditIfPaid } from "@/lib/deposits";

export const runtime = "nodejs";

/**
 * KiPay Webhook (root)
 * URL: https://nokstore.vercel.app/api/webhook
 *
 * Set this as the callback URL in KiPay panel.
 * Always re-checks status with KiPay before crediting (safe).
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const trxId = String(
      body.trx_id ||
      body.transaction_id ||
      body.id ||
      body.trxId ||
      ""
    );

    if (!trxId) {
      return NextResponse.json(
        { success: false, error: "trx_id wajib" },
        { status: 400 }
      );
    }

    // Optional secret header check
    const secret = process.env.KIPAY_WEBHOOK_SECRET || "";
    if (secret) {
      const hdr =
        req.headers.get("x-kipay-secret") ||
        req.headers.get("x-webhook-secret") ||
        req.headers.get("authorization") ||
        "";
      if (hdr !== secret && !hdr.endsWith(secret)) {
        return NextResponse.json(
          { success: false, error: "unauthorized" },
          { status: 401 }
        );
      }
    }

    // Always re-check with KiPay (do not trust body alone)
    const st = await kipay.getTransaction(trxId);
    if (!st.success || !st.data) {
      console.error("[webhook] getTransaction failed", trxId, st.error);
      return NextResponse.json(
        { success: false, error: st.error || "lookup failed" },
        { status: 502 }
      );
    }

    if (st.data.status !== "paid") {
      return NextResponse.json({
        success: true,
        ignored: true,
        status: st.data.status,
        credited: 0,
      });
    }

    // Credit user balance (idempotent)
    const amount = Number(st.data.requested_amount || st.data.amount || 0);
    const result = await autoCreditIfPaid(trxId, amount);

    return NextResponse.json({
      success: true,
      status: "paid",
      credited: result.credited,
      already: result.already,
      balance: result.balance,
      userId: result.userId,
      bonus: result.bonus,
      error: result.error,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    console.error("[webhook]", message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    provider: "kipay",
    endpoint: "/api/webhook",
    tip: "POST dari KiPay akan otomatis cek status & kredit saldo jika paid",
  });
}
