import { getSettings } from "./settings";

/** Penyesuaian harga tetap (Rp). Bisa + atau − */
export function storePriceAdjust(): number {
  const s = getSettings();
  const adj = Number((s as { priceAdjustRp?: number }).priceAdjustRp ?? 0);
  return Number.isFinite(adj) ? Math.round(adj) : 0;
}

/** @deprecated — diganti priceAdjustRp */
export function storeMarkupPct(): number {
  return Number(getSettings().markupPct || 0);
}

/**
 * Harga jual = modal + penyesuaian Rp (bisa minus).
 * Argumen ke-2 (pct) dibiarkan biar call site lama tidak error build.
 */
export function applyMarkup(base: number, _legacyPct?: number): number {
  const b = Math.round(Number(base) || 0);
  const adj = storePriceAdjust();
  const pct = storeMarkupPct();
  let price = b + adj;
  if (!adj && pct) {
    price = Math.ceil(b * (1 + pct / 100));
  }
  return Math.max(0, Math.round(price));
}

export function markupAmount(base: number): number {
  return applyMarkup(base) - Math.round(Number(base) || 0);
}
