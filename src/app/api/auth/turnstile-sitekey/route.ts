import { NextResponse } from "next/server";
import { getTurnstileSiteKey } from "@/lib/turnstile";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    success: true,
    siteKey: getTurnstileSiteKey(),
  });
}
