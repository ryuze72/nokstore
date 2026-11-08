/**
 * Store settings (admin-editable).
 * Priority: runtime memory → env STORE_SETTINGS → defaults
 */

export type StoreSettings = {
  markupPct: number;
  minDeposit: number;
  maxDeposit: number;
  depositStep: number;
  presets: number[];
  defaultServer: "s1" | "s2";
  announcement: string;
  maintenance: boolean;
  siteName: string;
  depositNote: string;
};

const DEFAULTS: StoreSettings = {
  markupPct: 0,
  minDeposit: 1000,
  maxDeposit: 2000000,
  depositStep: 1000,
  presets: [1000, 5000, 10000, 20000, 50000, 100000],
  defaultServer: "s2",
  announcement: "",
  maintenance: false,
  siteName: "NokStore",
  depositNote: "Scan QRIS di bawah · pembayaran ByFast",
};

declare global {
  // eslint-disable-next-line no-var
  var __nokstore_settings: StoreSettings | undefined;
}

function fromEnv(): Partial<StoreSettings> | null {
  const raw = process.env.STORE_SETTINGS;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Partial<StoreSettings>;
  } catch {
    return null;
  }
}

function normalize(s: Partial<StoreSettings> & Record<string, unknown>): StoreSettings {
  const markup = Number(
    s.markupPct ?? (s as { markup_pct?: number }).markup_pct ?? DEFAULTS.markupPct
  );
  const min = Number(
    s.minDeposit ?? (s as { min_deposit?: number }).min_deposit ?? DEFAULTS.minDeposit
  );
  const max = Number(s.maxDeposit ?? DEFAULTS.maxDeposit);
  const step = Number(s.depositStep ?? DEFAULTS.depositStep);
  let presets = Array.isArray(s.presets)
    ? s.presets.map(Number).filter((n) => Number.isFinite(n) && n > 0)
    : DEFAULTS.presets;
  if (presets.length === 0) presets = DEFAULTS.presets;
  presets = [...new Set(presets)].sort((a, b) => a - b);

  const server = s.defaultServer === "s1" ? "s1" : "s2";

  return {
    markupPct: Number.isFinite(markup)
      ? Math.min(100, Math.max(0, markup))
      : 0,
    minDeposit: Number.isFinite(min) ? Math.max(1000, Math.round(min)) : 1000,
    maxDeposit: Number.isFinite(max) ? Math.max(min || 1000, Math.round(max)) : 2000000,
    depositStep: Number.isFinite(step) ? Math.max(1, Math.round(step)) : 1000,
    presets,
    defaultServer: server,
    announcement: String(s.announcement ?? "").slice(0, 280),
    maintenance: Boolean(s.maintenance),
    siteName: String(
      s.siteName ?? (s as { site_name?: string }).site_name ?? DEFAULTS.siteName
    ).slice(0, 40),
    depositNote: String(
      s.depositNote ?? (s as { deposit_note?: string }).deposit_note ?? DEFAULTS.depositNote
    ).slice(0, 200),
  };
}

export function getSettings(): StoreSettings {
  if (globalThis.__nokstore_settings) {
    return globalThis.__nokstore_settings;
  }
  const env = fromEnv();
  if (!env && process.env.MARKUP_PCT != null) {
    const m = Number(process.env.MARKUP_PCT);
    if (Number.isFinite(m)) {
      return normalize({ ...DEFAULTS, markupPct: m });
    }
  }
  return normalize(env || DEFAULTS);
}

export function setSettings(partial: Partial<StoreSettings>): StoreSettings {
  const next = normalize({ ...getSettings(), ...partial });
  globalThis.__nokstore_settings = next;
  return next;
}

/** Samakan default dengan admin-auth (admin1123) */
export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin1123";
}
