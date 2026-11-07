import { readFile } from "fs/promises";
import { join } from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function loadHtml() {
  const dir = join(process.cwd(), "src/views");
  try {
    // prefer full file if present
    return await readFile(join(dir, "index.html"), "utf8");
  } catch {
    /* fall through */
  }
  const parts = ["index.part1.html", "index.part2.html", "index.part3.html"];
  let out = "";
  for (const p of parts) {
    out += await readFile(join(dir, p), "utf8");
  }
  return out;
}

export async function GET() {
  try {
    const html = await loadHtml();
    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return new Response(
      `<!DOCTYPE html><html><body style="font-family:sans-serif;background:#0b1220;color:#fff;padding:24px"><h1>UI belum siap</h1><p>${message}</p></body></html>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}
