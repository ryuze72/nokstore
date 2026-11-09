import { NextResponse } from "next/server";
import { inflateSync } from "zlib";
import { UI_B64_A } from "./ui-b64-a";
import { UI_B64_B } from "./ui-b64-b";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const B64 = UI_B64_A + UI_B64_B;

export async function GET() {
  const html = inflateSync(Buffer.from(B64, "base64")).toString("utf8");
  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
