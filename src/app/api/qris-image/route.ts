import { NextRequest, NextResponse } from "next/server";
import * as kipay from "@/lib/kipay";

export const runtime = "nodejs";

/**
 * Official KiPay pattern:
 * Browser → /api/qris-image?trx=... → Backend fetch qr.png with key → image/png
 * Jangan pernah taruh API key di atribut src browser.
 */
export async function GET(req: NextRequest) {
  const trx = (req.nextUrl.searchParams.get("trx") || "").trim();
  if (!trx || trx.length < 4 || trx.length > 128) {
    return NextResponse.json({ error: "trx invalid" }, { status: 400 });
  }

  // 1) PNG dari KiPay (public key dulu, lalu project key)
  const qr = await kipay.getQrPng(trx);
  if (qr.success && qr.bytes && qr.bytes.length > 100) {
    return new NextResponse(Buffer.from(qr.bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=20",
      },
    });
  }

  // 2) Ambil qr_payload → generate gambar tanpa key
  const st = await kipay.getTransaction(trx);
  if (st.success && st.data?.qr_payload) {
    const gen =
      "https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=8&data=" +
      encodeURIComponent(st.data.qr_payload);
    return NextResponse.redirect(gen, 302);
  }

  // 3) Redirect ke URL publik KiPay (qpg_pub) sebagai last resort
  try {
    return NextResponse.redirect(kipay.publicQrUrl(trx), 302);
  } catch {
    /* fallthrough */
  }

  return NextResponse.json(
    { error: qr.error || "QR tidak tersedia untuk transaksi ini" },
    { status: 502 }
  );
}
