import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import * as kipay from "@/lib/kipay";
import { autoCreditIfPaid } from "@/lib/deposits";

export const runtime = "nodejs";

/**
 * KiPay Webhook (root)
 * URL: https://nokstore.vercel.app/api/webhook
 *
 * Verifies Standard Webhooks signature (whsec_ secret).
 * Set KIPAY_WEBHOOK_SECRET in Vercel env.
 */
function verifyStandardWebhook(
  rawBody: string,
  headers: Headers,
  secret: string,
  toleranceSec = 300
): boolean {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sigHeader = headers.get("webhook-signature");
  if (!id || !ts || !sigHeader) return false;

  const now = Math.floor(Date.now() / 1000);
  const timestamp = Number(ts);
  if (!Number.isFinite(timestamp) || Math.abs(now - timestamp) > toleranceSec) {
    return false;
  }

  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signedContent = `${id}.${ts}.${rawBody}`;
  const expected = createHmac("sha256", key).update(signedContent).digest();

  const signatures = sigHeader.split(" ");
  for (const entry of signatures) {
    const [version, sig] = entry.split(",");
    if (version !== "v1" || !sig) continue;
    try {
      const given = Buffer.from(sig, "base64");
      if (given.length === expected.length && timingSafeEqual(given, expected)) {
        return true;
      }
    } catch {
      /* ignore bad base64 */
    }
  }
  return false;
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const secret = process.env.KIPAY_WEBHOOK_SECRET || "";

    if (secret) {
      const ok = verifyStandardWebhook(rawBody, req.headers, secret);
      if (!ok) {
        return NextResponse.json(
          { success: false, error: "invalid signature" },
          { status: 401 }
        );
      }
    }

    let body: Record<string, unknown> = {};
    try {
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return NextResponse.json(
        { success: false, error: "invalid json" },
        { status: 400 }
      );
    }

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

    // Always re-check with KiPay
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
    signature: "standard-webhooks",
    tip: "Set KIPAY_WEBHOOK_SECRET=whsec_... di Vercel",
  });
}
