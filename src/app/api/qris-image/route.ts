import { NextRequest, NextResponse } from "next/server";
import * as kipay from "@/lib/kipay";

export const runtime = "nodejs";

/**
 * Proxy QR image — never expose gateway keys to the browser.
 * GET /api/qris-image?trx=...
 */
export async function GET(req: NextRequest) {
  const trx = req.nextUrl.searchParams.get("trx") || "";
  if (!trx || trx.length < 4 || trx.length > 128) {
    return NextResponse.json({ error: "trx invalid" }, { status: 400 });
  }

  // Prefer KiPay
  if (kipay.isConfigured()) {
    const qr = await kipay.getQrPng(trx);
    if (qr.success && qr.bytes) {
      return new NextResponse(Buffer.from(qr.bytes), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "private, max-age=30",
        },
      });
    }
    // fallback: status may still be pending without png endpoint — generate via qrserver from payload
    const st = await kipay.getTransaction(trx);
    if (st.success && st.data?.qr_payload) {
      const url = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(st.data.qr_payload)}`;
      try {
        const img = await fetch(url, { cache: "no-store" });
        if (img.ok) {
          const buf = Buffer.from(await img.arrayBuffer());
          return new NextResponse(buf, {
            status: 200,
            headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=30" },
          });
        }
      } catch {
        /* ignore */
      }
    }
    return NextResponse.json({ error: qr.error || "QR tidak tersedia" }, { status: 502 });
  }

  return NextResponse.json(
    { error: "Payment gateway belum dikonfigurasi (KIPAY_PROJECT_KEY)" },
    { status: 503 }
  );
}
