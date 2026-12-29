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

  async function pngFromUrl(url: string): Promise<Buffer | null> {
    try {
      const img = await fetch(url, { cache: "no-store" });
      if (!img.ok) return null;
      return Buffer.from(await img.arrayBuffer());
    } catch {
      return null;
    }
  }

  function qrServerUrl(data: string) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=${encodeURIComponent(data)}`;
  }

  if (!kipay.isConfigured()) {
    return NextResponse.json(
      { error: "Payment gateway belum dikonfigurasi (KIPAY_PROJECT_KEY)" },
      { status: 503 }
    );
  }

  const qr = await kipay.getQrPng(trx);
  if (qr.success && qr.bytes && qr.bytes.length > 100) {
    return new NextResponse(Buffer.from(qr.bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=30",
      },
    });
  }

  const st = await kipay.getTransaction(trx);
  if (st.success && st.data) {
    const payload = st.data.qr_payload ? String(st.data.qr_payload).trim() : "";
    const url = st.data.qr_url ? String(st.data.qr_url).trim() : "";

    if (url && /^https?:\/\//i.test(url)) {
      const buf = await pngFromUrl(url);
      if (buf && buf.length > 100) {
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "private, max-age=30",
          },
        });
      }
    }

    if (payload) {
      const buf = await pngFromUrl(qrServerUrl(payload));
      if (buf && buf.length > 100) {
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "private, max-age=30",
          },
        });
      }
      return NextResponse.redirect(qrServerUrl(payload), 302);
    }
  }

  return NextResponse.json(
    { error: qr.error || "QR tidak tersedia untuk transaksi ini" },
    { status: 502 }
  );
}
