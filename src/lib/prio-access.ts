/**
 * Aturan buka Provider Prioritas Noko (s3).
 * - Admin force close → selalu tutup
 * - Admin force open → selalu buka
 * - Jumat (WIB) + prioFridayOpen → buka
 * - Deposit lunas >= target → buka
 */
import { getSettings, loadSettings, type StoreSettings } from "./settings";
import { getPaidDepositTotal } from "./prio-progress";

export const PRIO_TARGET = 100_000;

export function isFridayWIB(now = new Date()): boolean {
  try {
    const wd = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Jakarta",
      weekday: "short",
    }).format(now);
    return wd === "Fri";
  } catch {
    // fallback UTC+7 offset
    const t = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    return t.getUTCDay() === 5;
  }
}

export type PrioAccess = {
  open: boolean;
  reason: "force_close" | "force_open" | "friday" | "deposit" | "locked";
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
  now = new Date()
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
      target: PRIO_targetSafe(),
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

function PRIO_targetSafe() {
  return PRIO_TARGET;
}

export async function getPrioAccessForUser(userId?: string): Promise<PrioAccess> {
  const settings = await loadSettings();
  let paid = 0;
  if (userId) {
    try {
      const r = await getPaidDepositTotal(userId);
      paid = r.total;
    } catch {
      paid = 0;
    }
  }
  return resolvePrioAccess(settings, paid);
}

/** Cache-friendly helper from mem settings (after loadSettings). */
export function getPrioAccessSync(paidTotal = 0): PrioAccess {
  return resolvePrioAccess(getSettings(), paidTotal);
}
