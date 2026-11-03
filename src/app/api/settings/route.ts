import { NextRequest, NextResponse } from "next/server";
import { adminPassword, getSettings, setSettings } from "@/lib/settings";

export async function GET() {
  const s = getSettings();
  return NextResponse.json({ success: true, data: s });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const password = String(body.password || "");
    if (password !== adminPassword()) {
      return NextResponse.json(
        { success: false, error: "Password salah" },
        { status: 401 }
      );
    }

    const next = setSettings({
      markup_pct:
        body.markup_pct !== undefined ? Number(body.markup_pct) : undefined,
      min_deposit:
        body.min_deposit !== undefined ? Number(body.min_deposit) : undefined,
      presets: body.presets,
      site_name: body.site_name,
      deposit_note: body.deposit_note,
    });

    return NextResponse.json({
      success: true,
      data: next,
      note: "Tersimpan di memori server. Untuk permanen, set env STORE_SETTINGS di Vercel dengan JSON yang sama.",
      env_json: JSON.stringify(next),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
