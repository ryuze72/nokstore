import { NextRequest, NextResponse } from "next/server";
import { adminPassword, getSettings, setSettings } from "@/lib/settings";
import { verifyAdminToken, ADMIN_COOKIE_NAME } from "@/lib/admin-session";

export async function GET() {
  const s = getSettings();
  return NextResponse.json({ success: true, data: s });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Auth: cookie sesi admin ATAU password (ADMIN_PASSWORD)
    const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const session = await verifyAdminToken(cookieToken);
    const password = String(body.password || "");
    const passOk = password && password === adminPassword();

    if (!session && !passOk) {
      return NextResponse.json(
        { success: false, error: "Password salah / sesi admin tidak valid" },
        { status: 401 }
      );
    }

    const next = setSettings({
      markupPct:
        body.markupPct !== undefined
          ? Number(body.markupPct)
          : body.markup_pct !== undefined
            ? Number(body.markup_pct)
            : undefined,
      minDeposit:
        body.minDeposit !== undefined
          ? Number(body.minDeposit)
          : body.min_deposit !== undefined
            ? Number(body.min_deposit)
            : undefined,
      maxDeposit:
        body.maxDeposit !== undefined ? Number(body.maxDeposit) : undefined,
      depositStep:
        body.depositStep !== undefined ? Number(body.depositStep) : undefined,
      presets: body.presets,
      defaultServer: body.defaultServer,
      announcement: body.announcement,
      maintenance:
        body.maintenance !== undefined ? Boolean(body.maintenance) : undefined,
      siteName: body.siteName ?? body.site_name,
      depositNote: body.depositNote ?? body.deposit_note,
    });

    return NextResponse.json({
      success: true,
      data: next,
      note: "Tersimpan di memori server. Untuk permanen: set env STORE_SETTINGS di Vercel = JSON di bawah, lalu redeploy.",
      env_json: JSON.stringify(next),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
