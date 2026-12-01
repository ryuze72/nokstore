import { getSettings } from "./settings";

export type ProviderServer = "s1" | "s2" | "s3";

/** Penyesuaian harga global (Rp). */
export function storePriceAdjust(): number {
  const s = getSettings();
  if (s.priceMode === "api") return 0;
  const adj = Number(s.priceAdjustRp ?? 0);
  return Number.isFinite(adj) ? Math.round(adj) : 0;
}

/** Harga tetap per negara (Rp). Jika di-set, ini jadi harga jual akhir.
 *  Mendukung per-provider: key "countryId:s1|s2|s3", fallback ke "countryId".
 */
export function countryPriceAdjust(
  countryId?: string | number | null,
  server?: ProviderServer | null
): number {
  if (countryId == null || countryId === "") return 0;
  const s = getSettings();
  if (s.priceMode === "api") return 0;
  const map = s.countryPriceAdjust || {};
  const id = String(countryId);
  if (server) {
    const keyed = Number(map[`${id}:${server}`] ?? 0);
    if (Number.isFinite(keyed) && keyed > 0) return Math.round(keyed);
  }
  const n = Number(map[id] ?? 0);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function storeMarkupPct(): number {
  const s = getSettings();
  if (s.priceMode === "api") return 0;
  return Number(s.markupPct || 0);
}

/**
 * Harga jual:
 * - priceMode=api → harga normal = modal dari REST API (tanpa adjust)
 * - priceMode=adjust:
 *   - jika countryPriceAdjust di-set (per server atau global) → harga jual = nilai itu (absolute)
 *   - else → modal + globalRp (atau % legacy)
 */
export function applyMarkup(
  base: number,
  _legacyPct?: number,
  countryId?: string | number | null,
  server?: ProviderServer | null
): number {
  const b = Math.round(Number(base) || 0);
  const s = getSettings();

  // Harga normal: ikut REST API apa adanya
  if (s.priceMode === "api") {
    return Math.max(0, b);
  }

  const countryPrice = countryPriceAdjust(countryId, server);
  // Perubahan harga per negara: pakai nilai absolute
  if (countryPrice > 0) {
    return countryPrice;
  }

  const globalAdj = storePriceAdjust();
  const pct = storeMarkupPct();

  let price = b + globalAdj;
  // migrasi: hanya jika belum ada adjust Rp sama sekali
  if (!globalAdj && pct) {
    price = Math.ceil(b * (1 + pct / 100));
  }
  return Math.max(0, Math.round(price));
}

export function markupAmount(
  base: number,
  countryId?: string | number | null,
  server?: ProviderServer | null
): number {
  return applyMarkup(base, undefined, countryId, server) - Math.round(Number(base) || 0);
}
