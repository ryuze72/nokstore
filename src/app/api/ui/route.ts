import { NextResponse } from "next/server";
import { inflateSync } from "zlib";
import { readFile } from "fs/promises";
import { join } from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Payload kompresi (bukan HTML mentah) — HTML lengkap diinflate di server
    const b64 = await readFile(join(process.cwd(), "public", "ui.b64"), "utf8");
    const html = inflateSync(Buffer.from(b64.trim(), "base64")).toString("utf8");
    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return new NextResponse(
      `<!DOCTYPE html><html><body style="font-family:sans-serif;background:#0b1220;color:#fff;padding:24px"><h1>UI error</h1><p>${message}</p></body></html>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}
