import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import * as kipay from "@/lib/kipay";
import { autoCreditIfPaid } from "@/lib/deposits";

export const runtime = "nodejs";

/**
 * KiPay Webhook
 * URL: https://nokstore.vercel.app/api/webhook
 *
 * Headers yang dicek:
 * - X-Webhook-Timestamp
 * - X-Webhook-Delivery
 * - X-Webhook-Signature
 *
 * Set KIPAY_WEBHOOK_SECRET di Vercel.
 * Tetap re-check status ke KiPay sebelum kredit (aman).
 */
function verifyKipaySignature(
  rawBody: string,
  timestamp: string,
  deliveryId: string,
  signature: string,
  secret: string
): boolean {
  if (!timestamp || !signature || !secret) return false;

  // Common pattern: HMAC-SHA256 over timestamp.deliveryId.rawBody or timestamp.rawBody
  const candidates = [
    `${timestamp}.${rawBody}`,
    `${timestamp}.${deliveryId}.${rawBody}`,
    rawBody,
  ];

  const key = secret.startsWith("whsec_")
    ? Buffer.from(secret.replace(/^whsec_/, ""), "base64")
    : Buffer.from(secret);

  for (const msg of candidates) {
    try {
      const expected = createHmac("sha256", key).update(msg).digest("hex");
      const given = signature.replace(/^sha256=/, "").trim();
      const a = Buffer.from(expected);
      const b = Buffer.from(given);
      if (a.length === b.length && timingSafeEqual(a, b)) return true;

      // also try base64
      const expectedB64 = createHmac("sha256", key).update(msg).digest("base64");
      const a2 = Buffer.from(expectedB64);
      const b2 = Buffer.from(given);
      if (a2.length === b2.length && timingSafeEqual(a2, b2)) return true;
    } catch {
      /* continue */
    }
  }
  return false;
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const secret = process.env.KIPAY_WEBHOOK_SECRET || "";

    const timestamp = req.headers.get("x-webhook-timestamp") || "";
    const deliveryId = req.headers.get("x-webhook-delivery") || "";
    const signature = req.headers.get("x-webhook-signature") || "";

    if (secret) {
      const ok = verifyKipaySignature(rawBody, timestamp, deliveryId, signature, secret);
      if (!ok) {
        console.warn("[webhook] signature mismatch", { timestamp, deliveryId });
        return NextResponse.json(
          { success: false, error: "invalid signature" },
          { status: 401 }
        );
      }
    }

    let payload: Record<string, unknown> = {};
    try {
      payload = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return NextResponse.json(
        { success: false, error: "invalid json" },
        { status: 400 }
      );
    }

    const event = String(payload.event || "");
    const transaction = (payload.transaction || payload) as Record<string, unknown>;

    const trxId = String(
      transaction.trx_id ||
      transaction.transaction_id ||
      transaction.id ||
      payload.trx_id ||
      ""
    );

    if (!trxId) {
      return NextResponse.json(
        { success: false, error: "trx_id wajib" },
        { status: 400 }
      );
    }

    // Hanya proses kalau event paid (atau tidak ada event)
    if (event && event !== "transaction.paid" && event !== "paid") {
      return NextResponse.json({ success: true, ignored: true, event });
    }

    // Selalu re-check ke KiPay (jangan percaya webhook saja)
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
    headers: ["X-Webhook-Timestamp", "X-Webhook-Delivery", "X-Webhook-Signature"],
    tip: "Set KIPAY_WEBHOOK_SECRET di Vercel. Webhook hanya sebagai hint, status selalu di-cek ulang ke KiPay.",
  });
}
