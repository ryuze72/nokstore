import { NextRequest, NextResponse } from "next/server";
import * as kipay from "@/lib/kipay";

export const runtime = "nodejs";

/**
 * Proxy QR image — pakai public key KiPay (sama seperti halaman bayar resmi).
 * GET /api/qris-image?trx=...
 */
export async function GET(req: NextRequest) {
  const trx = req.nextUrl.searchParams.get("trx") || "";
  if (!trx || trx.length < 4 || trx.length > 128) {
    return NextResponse.json({ error: "trx invalid" }, { status: 400 });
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

  try {
    const url = kipay.publicQrUrl(trx);
    return NextResponse.redirect(url, 302);
  } catch {
    /* fall through */
  }

  const st = await kipay.getTransaction(trx);
  if (st.success && st.data?.qr_payload) {
    const gen = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=${encodeURIComponent(st.data.qr_payload)}`;
    return NextResponse.redirect(gen, 302);
  }

  return NextResponse.json(
    { error: qr.error || "QR tidak tersedia" },
    { status: 502 }
  );
}
