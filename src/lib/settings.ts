/**
 * Store settings (admin-editable).
 * Source of truth priority:
 *  1) runtime memory (set via /admin)
 *  2) env STORE_SETTINGS (JSON)
 *  3) defaults
 *
 * Catatan Vercel: memory hilang saat cold start.
 * Untuk permanen, set env STORE_SETTINGS di Vercel atau simpan lewat admin
 * lalu copy JSON ke env.
 */

export type StoreSettings = {
  markup_pct: number;
  min_deposit: number;
  presets: number[];
  site_name: string;
  /** teks bantuan di modal top-up */
  deposit_note: string;
};

const DEFAULTS: StoreSettings = {
  markup_pct: 0,
  min_deposit: 10000,
  presets: [10000, 20000, 50000, 100000, 200000],
  site_name: "NokStore",
  deposit_note: "Pembayaran via ByFast · fee mengikuti setting gateway",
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

function normalize(s: Partial<StoreSettings>): StoreSettings {
  const markup = Number(s.markup_pct ?? DEFAULTS.markup_pct);
  const min = Number(s.min_deposit ?? DEFAULTS.min_deposit);
  let presets = Array.isArray(s.presets)
    ? s.presets.map(Number).filter((n) => Number.isFinite(n) && n > 0)
    : DEFAULTS.presets;
  if (presets.length === 0) presets = DEFAULTS.presets;
  presets = [...new Set(presets)].sort((a, b) => a - b);

  return {
    markup_pct: Number.isFinite(markup)
      ? Math.min(100, Math.max(0, markup))
      : 0,
    min_deposit: Number.isFinite(min) ? Math.max(1000, Math.round(min)) : 10000,
    presets,
    site_name: String(s.site_name || DEFAULTS.site_name).slice(0, 40),
    deposit_note: String(s.deposit_note || DEFAULTS.deposit_note).slice(0, 200),
  };
}

export function getSettings(): StoreSettings {
  if (globalThis.__nokstore_settings) {
    return globalThis.__nokstore_settings;
  }
  const env = fromEnv();
  // env MARKUP_PCT legacy override if STORE_SETTINGS absent
  if (!env && process.env.MARKUP_PCT != null) {
    const m = Number(process.env.MARKUP_PCT);
    if (Number.isFinite(m)) {
      return normalize({ ...DEFAULTS, markup_pct: m });
    }
  }
  return normalize(env || DEFAULTS);
}

export function setSettings(partial: Partial<StoreSettings>): StoreSettings {
  const next = normalize({ ...getSettings(), ...partial });
  globalThis.__nokstore_settings = next;
  return next;
}

export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || "arga";
}
