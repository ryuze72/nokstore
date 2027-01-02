import { NextRequest, NextResponse } from "next/server";
import {
  loadSettings,
  saveSettings,
  type BonusTier,
  type StoreSettings,
} from "@/lib/settings";
import { requireAdminRequest } from "@/lib/admin-auth";
import { extractClientIp, isIpAllowed } from "@/lib/admin-ip";

export const runtime = "nodejs";

export async function GET() {
  let s = await loadSettings();

  // Auto-clear stored XSS payload if still present
  const ann = String(s.announcement || "");
  if (/<\s*img|onerror\s*=|javascript:|HACKED\s+BY/i.test(ann)) {
    try {
      s = await saveSettings({ announcement: "" });
    } catch {
      // still return sanitized view even if write fails
      s = { ...s, announcement: "" };
    }
  }

  return NextResponse.json(
    { success: true, data: s },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache" } }
  );
}

export async function POST(req: NextRequest) {
  try {
    if (!(await isIpAllowed(extractClientIp(req.headers)))) {
      return NextResponse.json(
        { success: false, error: "IP tidak diizinkan" },
        { status: 403 }
      );
    }

    const session = await requireAdminRequest(req);
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Sesi admin tidak valid" },
        { status: 401 }
      );
    }

    const body = await req.json();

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
          if (
            second.toLowerCase().includes("%") ||
            (!second.toLowerCase().startsWith("rp") && Number(second) <= 50)
          ) {
            return { min, bonusPct: Number(String(second).replace("%", "")) };
          }
          return { min, bonus: Number(String(second).replace(/[^\d]/g, "")) };
        })
        .filter((t: BonusTier) => Number.isFinite(t.min));
    }

    const partial: Partial<StoreSettings> = {
      priceMode:
        body.priceMode !== undefined
          ? (String(body.priceMode).toLowerCase() === "api" ? "api" : "adjust")
          : body.price_mode !== undefined
            ? (String(body.price_mode).toLowerCase() === "api" ? "api" : "adjust")
            : undefined,
      markupPct:
        body.markupPct !== undefined
          ? Number(body.markupPct)
          : body.markup_pct !== undefined
            ? Number(body.markup_pct)
            : undefined,
      priceAdjustRp:
        body.priceAdjustRp !== undefined
          ? Number(body.priceAdjustRp)
          : body.price_adjust_rp !== undefined
            ? Number(body.price_adjust_rp)
            : undefined,
      countryPriceAdjust:
        body.countryPriceAdjust !== undefined
          ? body.countryPriceAdjust
          : body.country_price_adjust !== undefined
            ? body.country_price_adjust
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
      referralSignupBonus:
        body.referralSignupBonus !== undefined
          ? Number(body.referralSignupBonus)
          : undefined,
      referralInviterBonus:
        body.referralInviterBonus !== undefined
          ? Number(body.referralInviterBonus)
          : undefined,
      prioForceOpen:
        body.prioForceOpen !== undefined ? Boolean(body.prioForceOpen) : undefined,
      prioForceClose:
        body.prioForceClose !== undefined ? Boolean(body.prioForceClose) : undefined,
      prioFridayOpen:
        body.prioFridayOpen !== undefined ? Boolean(body.prioFridayOpen) : undefined,
    };

    for (const k of Object.keys(partial) as (keyof StoreSettings)[]) {
      if (partial[k] === undefined) delete partial[k];
    }

    if (partial.priceAdjustRp !== undefined || partial.countryPriceAdjust) {
      partial.markupPct = 0;
    }

    if (partial.prioForceClose === true) partial.prioForceOpen = false;
    if (partial.prioForceOpen === true) partial.prioForceClose = false;

    const stripHtml = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, "").trim();
    if (partial.announcement !== undefined) partial.announcement = stripHtml(partial.announcement);
    if (partial.siteName !== undefined) partial.siteName = stripHtml(partial.siteName);
    if (partial.depositNote !== undefined) partial.depositNote = stripHtml(partial.depositNote);

    const next = await saveSettings(partial);

    return NextResponse.json({
      success: true,
      data: next,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
