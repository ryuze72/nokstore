import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * UI toko dilayani static: /index.html (public/index.html).
 * Endpoint ini hanya redirect biar path lama /api/ui tidak error.
 */
export async function GET(req: Request) {
  return NextResponse.redirect(new URL("/index.html", req.url), 307);
}
