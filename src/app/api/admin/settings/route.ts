import { NextRequest, NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin-auth";
import { loadSettings, saveSettings, type StoreSettings } from "@/lib/settings";
import { getRedis, hasRedis } from "@/lib/redis";
import { listUsers } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 15;

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  // Settings first — never block the whole page on leaderboard
  const settings = await loadSettings();

  let leaderboard: { username: string; id: string; referralCode: string; count: number }[] =
    [];
  try {
    // Soft budget: skip heavy scan if too slow
    const start = Date.now();
    const users = await listUsers();
    if (hasRedis() && users.length) {
      const r = getRedis()!;
      const chunk = 25;
      for (let i = 0; i < users.length && Date.now() - start < 4000; i += chunk) {
        const slice = users.slice(i, i + chunk);
        const rows = await Promise.all(
          slice.map(async (u) => {
            try {
              const data = await r.hgetall<Record<string, string>>(`user:${u.id}`);
              const count = Number(data?.referralCount || 0);
              const code = String(data?.referralCode || "");
              if (count > 0 || code) {
                return {
                  id: u.id,
                  username: u.username,
                  referralCode: code,
                  count,
                };
              }
            } catch {
              /* skip */
            }
            return null;
          })
        );
        for (const row of rows) {
          if (row) leaderboard.push(row);
        }
      }
    }
    leaderboard.sort((a, b) => b.count - a.count);
    leaderboard = leaderboard.slice(0, 30);
  } catch (e) {
    console.error("[admin.settings leaderboard]", e);
  }

  return NextResponse.json({
    success: true,
    data: { settings, leaderboard },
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
