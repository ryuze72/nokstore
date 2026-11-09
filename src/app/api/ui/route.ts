import { NextResponse } from "next/server";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Full storefront HTML from public/sf0.txt … sf7.txt */
export async function GET() {
  try {
    const dir = join(process.cwd(), "public");
    let html = "";
    for (let i = 0; i < 8; i++) {
      const p = join(dir, `sf${i}.txt`);
      if (!existsSync(p)) {
        return new NextResponse(
          `<!DOCTYPE html><html><body style="font-family:system-ui;padding:24px">
           <h1>UI part missing: sf${i}.txt</h1>
           <p>Redeploy or upload public/sf0–sf7.txt</p>
           </body></html>`,
          { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
        );
      }
      html += readFileSync(p, "utf8");
    }
    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return new NextResponse(
      `<!DOCTYPE html><html><body style="font-family:system-ui;padding:24px">
       <h1>UI error</h1><pre>${msg}</pre></body></html>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}
