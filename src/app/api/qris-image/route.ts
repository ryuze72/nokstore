import { NextRequest, NextResponse } from "next/server";

const BASE = process.env.BYFAST_API_BASE || "https://byfastt.biz.id";

/**
 * Proxy gambar QRIS ByFast supaya tampil di modal tanpa buka web ByFast.
 * GET /api/qris-image?trx=INV-XXXX
 */
export async function GET(req: NextRequest) {
  const trx = req.nextUrl.searchParams.get("trx") || "";
  if (!trx || !/^INV-[A-Z0-9]+$/i.test(trx)) {
    return NextResponse.json({ error: "trx invalid" }, { status: 400 });
  }

  try {
    const pageUrl = `${BASE}/qris/${trx}`;
    // Ambil Location redirect → biasanya api.qrserver.com
    const head = await fetch(pageUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
    });
    let imageUrl = head.headers.get("location") || "";
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      imageUrl = new URL(imageUrl, BASE).toString();
    }

    if (!imageUrl) {
      // fallback: follow redirects
      const followed = await fetch(pageUrl, { cache: "no-store" });
      const buf = Buffer.from(await followed.arrayBuffer());
      const ct = followed.headers.get("content-type") || "image/png";
      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": ct,
          "Cache-Control": "public, max-age=60",
        },
      });
    }

    const img = await fetch(imageUrl, { cache: "no-store" });
    if (!img.ok) {
      return NextResponse.json({ error: "gagal ambil gambar QR" }, { status: 502 });
    }
    const buf = Buffer.from(await img.arrayBuffer());
    const ct = img.headers.get("content-type") || "image/png";
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": ct,
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
