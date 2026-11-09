import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Redirect legacy /api/ui → static storefront */
export async function GET(req: Request) {
  return NextResponse.redirect(new URL("/index.html", req.url), 307);
}
