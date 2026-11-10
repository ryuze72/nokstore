import { NextRequest, NextResponse } from "next/server";
import * as kipay from "@/lib/kipay";

export const runtime = "nodejs";

/**
 * GET /api/checkout/qr/[trxId]
 * Proxy QR PNG dari KiPay (docs: jangan expose API key di <img src>).
 */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ trxId: string }> }
) {
  const { trxId } = await ctx.params;
  if (!trxId || trxId.length < 4 || trxId.length > 128) {
    return NextResponse.json({ error: "trx invalid" }, { status: 400 });
  }

  if (!kipay.isConfigured()) {
    return NextResponse.json(
      { error: "KIPAY_PROJECT_KEY belum di-set" },
      { status: 503 }
    );
  }

  const qr = await kipay.getQrPng(trxId);
  if (qr.success && qr.bytes) {
    return new NextResponse(Buffer.from(qr.bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=30",
      },
    });
  }

  // Fallback: generate dari qr_payload
  const st = await kipay.getTransaction(trxId);
  if (st.success && st.data?.qr_payload) {
    try {
      const url = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(st.data.qr_payload)}`;
      const img = await fetch(url, { cache: "no-store" });
      if (img.ok) {
        const buf = Buffer.from(await img.arrayBuffer());
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "private, max-age=30",
          },
        });
      }
    } catch {
      /* ignore */
    }
  }

  return NextResponse.json(
    { error: qr.error || "QR tidak tersedia" },
    { status: 502 }
  );
}
