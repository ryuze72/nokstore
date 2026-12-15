/**
 * Store settings (admin-editable).
 * Priority: Redis (permanen) → runtime memory → env STORE_SETTINGS → defaults
 *
 * PENTING: selalu pakai loadSettings()/saveSettings() di API route.
 * getSettings() hanya cache memori instance (bisa kosong setelah cold start).
 */
import { getRedis, hasRedis } from "./redis";

export type BonusTier = {
  min: number;
  bonusPct?: number;
  bonus?: number;
};

/** api = harga normal (ikuti Nokos REST, tanpa adjust). adjust = pakai priceAdjustRp + country */
export type PriceMode = "api" | "adjust";

export type StoreSettings = {
  markupPct: number;
  /** Mode harga: api = normal dari REST API; adjust = penyesuaian Rp */
  priceMode: PriceMode;
  /** Penyesuaian harga global (Rp) semua negara — hanya jika priceMode=adjust */
  priceAdjustRp: number;
  /** Harga jual tetap per countryId → Rp (absolute, bukan penambahan) */
  countryPriceAdjust: Record<string, number>;
  minDeposit: number;
  maxDeposit: number;
  depositStep: number;
  presets: number[];
  defaultServer: "s1" | "s2";
  announcement: string;
  maintenance: boolean;
  siteName: string;
  depositNote: string;
  waCs: string;
  bonusTiers: BonusTier[];
  referralEnabled: boolean;
  referralBonusPct: number;
  referralSignupBonus: number;
  referralInviterBonus: number;
  /** Prioritas Noko: admin paksa buka (override deposit & hari) */
  prioForceOpen: boolean;
  /** Prioritas Noko: admin paksa tutup (menang atas Jumat & force open) */
  prioForceClose: boolean;
  /** Prioritas Noko: otomatis buka setiap hari Jumat (WIB) */
  prioFridayOpen: boolean;
};

const DEFAULTS: StoreSettings = {
  markupPct: 0,
  priceMode: "adjust",
  priceAdjustRp: 0,
  countryPriceAdjust: {},
  minDeposit: 1000,
  maxDeposit: 2000000,
  depositStep: 1000,
  presets: [1000, 5000, 10000, 20000, 50000, 100000],
  defaultServer: "s2",
  announcement: "",
  maintenance: false,
  siteName: "NokosReceh",
  depositNote: "Scan QRIS di bawah",
  waCs: "6283829596033",
  bonusTiers: [
    { min: 50000, bonusPct: 2 },
    { min: 100000, bonusPct: 3 },
    { min: 200000, bonusPct: 5 },
  ],
  referralEnabled: true,
  referralBonusPct: 0,
  referralSignupBonus: 0,
  referralInviterBonus: 0,
  prioForceOpen: false,
  prioForceClose: false,
  prioFridayOpen: true,
};

const REDIS_KEY = "store:settings";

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

function normalizeTiers(raw: unknown): BonusTier[] {
  if (!Array.isArray(raw)) return DEFAULTS.bonusTiers;
  const out: BonusTier[] = [];
  for (const t of raw) {
    if (!t || typeof t !== "object") continue;
    const min = Number((t as BonusTier).min);
    if (!Number.isFinite(min) || min < 0) continue;
    const bonusPct = Number((t as BonusTier).bonusPct);
    const bonus = Number((t as BonusTier).bonus);
    const row: BonusTier = { min: Math.round(min) };
    if (Number.isFinite(bonusPct) && bonusPct > 0) {
      row.bonusPct = Math.min(50, Math.max(0, bonusPct));
    } else if (Number.isFinite(bonus) && bonus > 0) {
      row.bonus = Math.round(bonus);
    } else continue;
    out.push(row);
  }
  out.sort((a, b) => a.min - b.min);
  return out.length ? out : DEFAULTS.bonusTiers;
}

function normalizeCountryAdjust(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = String(k).trim();
    const n = Math.round(Number(v));
    if (!id || !Number.isFinite(n) || n === 0) continue;
    out[id] = Math.max(-100000, Math.min(100000, n));
  }
  return out;
}

function normalizePriceMode(raw: unknown): PriceMode {
  const s = String(raw || "").toLowerCase().trim();
  if (s === "api" || s === "normal" || s === "raw") return "api";
  return "adjust";
}

/** Strip all HTML tags + control chars from announcement (anti-XSS). */
function sanitizeAnnouncement(raw: unknown): string {
  let s = String(raw ?? "");
  // remove tags
  s = s.replace(/<[^>]*>/g, "");
  // decode common entities so they don't reappear as tags later
  s = s
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, "&");
  // strip again after decode
  s = s.replace(/<[^>]*>/g, "");
  // remove control chars except newline/tab
  s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  s = s.trim().slice(0, 280);
  // Wipe known defacement / XSS test payloads
  if (/HACKED\s+BY|QORZET|onerror\s*=|window\.__xss/i.test(s)) {
    return "";
  }
  return s;
}

function normalize(s: Partial<StoreSettings> & Record<string, unknown>): StoreSettings {
  const markup = Number(
    s.markupPct ?? (s as { markup_pct?: number }).markup_pct ?? DEFAULTS.markupPct
  );
  const adj = Number(
    s.priceAdjustRp ??
      (s as { price_adjust_rp?: number }).price_adjust_rp ??
      DEFAULTS.priceAdjustRp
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

  let waCs = String(s.waCs ?? (s as { wa_cs?: string }).wa_cs ?? DEFAULTS.waCs).replace(
    /\D/g,
    ""
  );
  if (waCs.startsWith("0")) waCs = "62" + waCs.slice(1);
  if (!waCs) waCs = DEFAULTS.waCs;

  const refPct = Number(s.referralBonusPct ?? DEFAULTS.referralBonusPct);
  const signupB = Number(s.referralSignupBonus ?? DEFAULTS.referralSignupBonus);
  const inviterB = Number(s.referralInviterBonus ?? DEFAULTS.referralInviterBonus);

  const priceMode = normalizePriceMode(
    s.priceMode ?? (s as { price_mode?: string }).price_mode
  );

  // Prioritas Noko access flags
  const prioForceOpen =
    s.prioForceOpen !== undefined
      ? Boolean(s.prioForceOpen)
      : DEFAULTS.prioForceOpen;
  const prioForceClose =
    s.prioForceClose !== undefined
      ? Boolean(s.prioForceClose)
      : DEFAULTS.prioForceClose;
  // default true jika belum pernah di-set
  const prioFridayOpen =
    s.prioFridayOpen !== undefined
      ? Boolean(s.prioFridayOpen)
      : DEFAULTS.prioFridayOpen;

  return {
    markupPct: Number.isFinite(markup) ? Math.min(100, Math.max(0, markup)) : 0,
    priceMode,
    priceAdjustRp: Number.isFinite(adj)
      ? Math.max(-100000, Math.min(100000, Math.round(adj)))
      : 0,
    countryPriceAdjust: normalizeCountryAdjust(
      s.countryPriceAdjust ?? (s as { country_price_adjust?: unknown }).country_price_adjust
    ),
    minDeposit: Number.isFinite(min) ? Math.max(1000, Math.round(min)) : 1000,
    maxDeposit: Number.isFinite(max) ? Math.max(min || 1000, Math.round(max)) : 2000000,
    depositStep: Number.isFinite(step) ? Math.max(1, Math.round(step)) : 1000,
    presets,
    defaultServer: server,
    announcement: sanitizeAnnouncement(s.announcement),
    maintenance: Boolean(s.maintenance),
    siteName: String(
      s.siteName ?? (s as { site_name?: string }).site_name ?? DEFAULTS.siteName
    ).slice(0, 40),
    depositNote: String(
      s.depositNote ?? (s as { deposit_note?: string }).deposit_note ?? DEFAULTS.depositNote
    ).slice(0, 200),
    waCs,
    bonusTiers: normalizeTiers(s.bonusTiers ?? (s as { bonus_tiers?: unknown }).bonus_tiers),
    referralEnabled:
      s.referralEnabled !== undefined ? Boolean(s.referralEnabled) : DEFAULTS.referralEnabled,
    referralBonusPct: Number.isFinite(refPct)
      ? Math.min(50, Math.max(0, refPct))
      : DEFAULTS.referralBonusPct,
    referralSignupBonus: Number.isFinite(signupB)
      ? Math.max(0, Math.round(signupB))
      : 0,
    referralInviterBonus: Number.isFinite(inviterB)
      ? Math.max(0, Math.round(inviterB))
      : 0,
    prioForceOpen,
    prioForceClose,
    prioFridayOpen,
  };
}

/** Cache memori saja — jangan andalkan tanpa loadSettings() dulu. */
export function getSettings(): StoreSettings {
  if (globalThis.__nokstore_settings) {
    return globalThis.__nokstore_settings;
  }
  const env = fromEnv();
  return normalize(env || DEFAULTS);
}

/** Baca pengaturan permanen dari Redis (sumber kebenaran). */
export async function loadSettings(): Promise<StoreSettings> {
  if (hasRedis()) {
    try {
      const raw = await getRedis()!.get<string>(REDIS_KEY);
      if (raw) {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        const next = normalize(parsed as Partial<StoreSettings>);
        // Persist cleaned version if sanitizer removed payload
        const prevAnn = String((parsed as any)?.announcement || "");
        if (prevAnn && next.announcement !== prevAnn) {
          try {
            await getRedis()!.set(REDIS_KEY, JSON.stringify(next));
          } catch {}
        }
        globalThis.__nokstore_settings = next;
        return next;
      }
    } catch (e) {
      console.error("[settings.load]", e);
    }
  }
  const seeded = normalize(fromEnv() || DEFAULTS);
  globalThis.__nokstore_settings = seeded;
  if (hasRedis()) {
    try {
      await getRedis()!.set(REDIS_KEY, JSON.stringify(seeded));
    } catch (e) {
      console.error("[settings.seed]", e);
    }
  }
  return seeded;
}

export function setSettings(partial: Partial<StoreSettings>): StoreSettings {
  const base = globalThis.__nokstore_settings || normalize(fromEnv() || DEFAULTS);
  const next = normalize({ ...base, ...partial });
  globalThis.__nokstore_settings = next;
  return next;
}

/** Simpan permanen ke Redis. Merge dari Redis dulu, bukan dari env. */
export async function saveSettings(
  partial: Partial<StoreSettings>
): Promise<StoreSettings> {
  const current = await loadSettings();

  let mergedPartial = { ...partial };
  if (partial.countryPriceAdjust) {
    mergedPartial = {
      ...partial,
      countryPriceAdjust: {
        ...(current.countryPriceAdjust || {}),
        ...partial.countryPriceAdjust,
      },
    };
  }

  const next = normalize({ ...current, ...mergedPartial });
  globalThis.__nokstore_settings = next;

  if (hasRedis()) {
    try {
      await getRedis()!.set(REDIS_KEY, JSON.stringify(next));
      const check = await getRedis()!.get<string>(REDIS_KEY);
      if (!check) console.error("[settings.save] redis write kosong");
    } catch (e) {
      console.error("[settings.save]", e);
      throw new Error("Gagal menyimpan pengaturan ke Redis");
    }
  } else {
    console.warn("[settings.save] Redis tidak tersedia — pengaturan hanya di memori instance");
  }
  return next;
}

/** Set/hapus adjust 1 negara (0 = hapus override) */
export async function setCountryPriceAdjust(
  countryId: string | number,
  amountRp: number
): Promise<StoreSettings> {
  const id = String(countryId);
  const cur = { ...(await loadSettings()).countryPriceAdjust };
  const n = Math.round(Number(amountRp) || 0);
  if (!n) delete cur[id];
  else cur[id] = Math.max(-100000, Math.min(100000, n));
  return saveSettings({ countryPriceAdjust: cur });
}

export function calcDepositBonus(amount: number, tiers?: BonusTier[]): number {
  const list = (tiers && tiers.length ? tiers : getSettings().bonusTiers).slice();
  list.sort((a, b) => a.min - b.min);
  let bonus = 0;
  for (const t of list) {
    if (amount >= t.min) {
      if (t.bonusPct && t.bonusPct > 0) bonus = Math.floor((amount * t.bonusPct) / 100);
      else if (t.bonus && t.bonus > 0) bonus = Math.round(t.bonus);
    }
  }
  return Math.max(0, bonus);
}

export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin1123";
}
