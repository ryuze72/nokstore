import { NextRequest, NextResponse } from "next/server";
import { adminPassword, getSettings, setSettings, type BonusTier } from "@/lib/settings";
import { verifyAdminToken, ADMIN_COOKIE_NAME } from "@/lib/admin-session";

export async function GET() {
  const s = getSettings();
  return NextResponse.json({ success: true, data: s });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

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

    let bonusTiers: BonusTier[] | undefined = undefined;
    if (body.bonusTiers !== undefined) {
      bonusTiers = Array.isArray(body.bonusTiers) ? body.bonusTiers : [];
    } else if (typeof body.bonusTiersText === "string") {
      bonusTiers = String(body.bonusTiersText)
        .split(/[\n;]+/)
        .map((line: string) => line.trim())
        .filter(Boolean)
        .map((line: string) => {
          const parts = line.split(/[,|\s]+/).map((x) => x.trim()).filter(Boolean);
          const min = Number(parts[0]);
          const second = parts[1] || "";
          if (second.toLowerCase().includes("%") || (!second.toLowerCase().startsWith("rp") && Number(second) <= 50)) {
            return { min, bonusPct: Number(String(second).replace("%", "")) };
          }
          return { min, bonus: Number(String(second).replace(/[^\d]/g, "")) };
        })
        .filter((t: BonusTier) => Number.isFinite(t.min));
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
      waCs: body.waCs ?? body.wa_cs,
      bonusTiers,
      referralEnabled:
        body.referralEnabled !== undefined
          ? Boolean(body.referralEnabled)
          : undefined,
      referralBonusPct:
        body.referralBonusPct !== undefined
          ? Number(body.referralBonusPct)
          : undefined,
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
