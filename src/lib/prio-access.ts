/**
 * Aturan buka Provider Prioritas Noko (s3).
 * - Admin force close → selalu tutup
 * - Admin force open → selalu buka
 * - Username whitelist (testing) → buka
 * - Jumat (WIB) + prioFridayOpen → buka
 * - Deposit lunas >= target → buka
 */
import { getSettings, loadSettings, type StoreSettings } from "./settings";
import { getPaidDepositTotal } from "./prio-progress";
import { getUserPublic } from "./user-store";

export const PRIO_TARGET = 100_000;

/** Akun testing yang boleh Prioritas tanpa deposit (hari ini WIB). */
const TEST_WHITELIST = new Set(["woilah"]);

function isWhitelistUser(username?: string | null): boolean {
  const u = String(username || "").toLowerCase().trim();
  if (!u || !TEST_WHITELIST.has(u)) return false;
  // Khusus hari ini (6 Des 2026) WIB — setelah itu whitelist mati otomatis
  try {
    const d = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    return d === "2026-12-06";
  } catch {
    const t = new Date(Date.now() + 7 * 60 * 60 * 1000);
    return t.toISOString().slice(0, 10) === "2026-12-06";
  }
}

export function isFridayWIB(now = new Date()): boolean {
  try {
    const wd = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      weekday: "short",
    }).format(now);
    return wd === "Fri";
  } catch {
    const t = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    return t.getUTCDay() === 5;
  }
}

export type PrioAccess = {
  open: boolean;
  reason: "force_close" | "force_open" | "friday" | "deposit" | "whitelist" | "locked";
  isFriday: boolean;
  paidTotal: number;
  target: number;
  forceOpen: boolean;
  forceClose: boolean;
  fridayEnabled: boolean;
};

export function resolvePrioAccess(
  settings: StoreSettings,
  paidTotal: number,
  now = new Date(),
  username?: string | null
): PrioAccess {
  const forceClose = Boolean((settings as StoreSettings & { prioForceClose?: boolean }).prioForceClose);
  const forceOpen = Boolean((settings as StoreSettings & { prioForceOpen?: boolean }).prioForceOpen);
  const fridayEnabled =
    (settings as StoreSettings & { prioFridayOpen?: boolean }).prioFridayOpen !== false;
  const friday = isFridayWIB(now);
  const paid = Math.max(0, Math.round(Number(paidTotal) || 0));

  if (forceClose) {
    return {
      open: false,
      reason: "force_close",
      isFriday: friday,
      paidTotal: paid,
      target: PRIO_TARGET,
      forceOpen,
      forceClose,
      fridayEnabled,
    };
  }
  if (forceOpen) {
    return {
      open: true,
      reason: "force_open",
      isFriday: friday,
      paidTotal: paid,
      target: PRIO_TARGET,
      forceOpen,
      forceClose,
      fridayEnabled,
    };
  }
  if (isWhitelistUser(username)) {
    return {
      open: true,
      reason: "whitelist",
      isFriday: friday,
      paidTotal: paid,
      target: PRIO_TARGET,
      forceOpen,
      forceClose,
      fridayEnabled,
    };
  }
  if (fridayEnabled && friday) {
    return {
      open: true,
      reason: "friday",
      isFriday: friday,
      paidTotal: paid,
      target: PRIO_TARGET,
      forceOpen,
      forceClose,
      fridayEnabled,
    };
  }
  if (paid >= PRIO_TARGET) {
    return {
      open: true,
      reason: "deposit",
      isFriday: friday,
      paidTotal: paid,
      target: PRIO_TARGET,
      forceOpen,
      forceClose,
      fridayEnabled,
    };
  }
  return {
    open: false,
    reason: "locked",
    isFriday: friday,
    paidTotal: paid,
    target: PRIO_TARGET,
    forceOpen,
    forceClose,
    fridayEnabled,
  };
}

export async function getPrioAccessForUser(userId?: string): Promise<PrioAccess> {
  const settings = await loadSettings();
  let paid = 0;
  let username: string | undefined;
  if (userId) {
    try {
      const r = await getPaidDepositTotal(userId);
      paid = r.total;
    } catch {
      paid = 0;
    }
    try {
      const u = await getUserPublic(userId);
      username = u?.username;
    } catch {
      /* ignore */
    }
  }
  return resolvePrioAccess(settings, paid, new Date(), username);
}

/** Cache-friendly helper from mem settings (after loadSettings). */
export function getPrioAccessSync(paidTotal = 0, username?: string | null): PrioAccess {
  return resolvePrioAccess(getSettings(), paidTotal, new Date(), username);
}
