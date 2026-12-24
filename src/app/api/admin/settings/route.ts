import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { loadSettings, saveSettings, type StoreSettings } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 10;

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  // Hanya settings — jangan scan user/leaderboard di sini (bikin menu Pengaturan hang)
  let settings = await loadSettings();

  // Auto-clear if announcement still contains XSS-looking payload
  const ann = String(settings.announcement || "");
  if (/<\s*img|onerror\s*=|javascript:|HACKED\s+BY/i.test(ann)) {
    settings = await saveSettings({ announcement: "" });
    await writeAudit({
      actor: "system",
      action: "settings.auto_clear_xss_announcement",
      before: { announcement: ann.slice(0, 200) },
      after: { announcement: "" },
    }).catch(() => {});
  }

  return NextResponse.json({
    success: true,
    data: { settings, leaderboard: [] as { username: string; id: string; referralCode: string; count: number }[] },
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as Partial<StoreSettings> & {
      action?: string;
    };

    const allowed: (keyof StoreSettings)[] = [
      "referralEnabled",
      "referralBonusPct",
      "referralSignupBonus",
      "referralInviterBonus",
      "announcement",
      "maintenance",
      "siteName",
      "waCs",
      "markupPct",
      "priceMode",
      "priceAdjustRp",
      "countryPriceAdjust",
      "minDeposit",
      "maxDeposit",
      "depositStep",
      "presets",
      "defaultServer",
      "depositNote",
      "bonusTiers",
      "prioForceOpen",
      "prioForceClose",
      "prioFridayOpen",
    ];

    const partial: Partial<StoreSettings> = {};
    for (const k of allowed) {
      if (body[k] !== undefined) {
        // @ts-expect-error index
        partial[k] = body[k];
      }
    }

    if (partial.priceMode !== undefined) {
      const m = String(partial.priceMode).toLowerCase();
      partial.priceMode = m === "api" || m === "normal" || m === "raw" ? "api" : "adjust";
    }

    if (partial.priceAdjustRp !== undefined || partial.countryPriceAdjust !== undefined) {
      partial.markupPct = 0;
    }

    if (partial.prioForceClose === true) {
      partial.prioForceOpen = false;
    }
    if (partial.prioForceOpen === true) {
      partial.prioForceClose = false;
    }

    const stripHtml = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, "").trim();
    if (partial.announcement !== undefined) partial.announcement = stripHtml(partial.announcement);
    if (partial.siteName !== undefined) partial.siteName = stripHtml(partial.siteName);
    if (partial.depositNote !== undefined) partial.depositNote = stripHtml(partial.depositNote);

    const next = await saveSettings(partial);
    await writeAudit({
      actor: "admin",
      action: "settings.update",
      after: partial,
    }).catch(() => {});

    return NextResponse.json({ success: true, data: next });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
