import { getSettings } from "./settings";

/** Penyesuaian harga tetap (Rp). Bisa + atau − */
export function storePriceAdjust(): number {
  const s = getSettings();
  // prefer field baru; fallback 0
  const adj = Number(
    (s as { priceAdjustRp?: number }).priceAdjustRp ?? 0
  );
  return Number.isFinite(adj) ? Math.round(adj) : 0;
}

/** @deprecated pakai storePriceAdjust — tetap ada biar import lama tidak putus */
export function storeMarkupPct(): number {
  return Number(getSettings().markupPct || 0);
}

/**
 * Harga jual = modal + penyesuaian Rp (bisa minus).
 * Minimal Rp0.
 */
export function applyMarkup(base: number): number {
  const b = Math.round(Number(base) || 0);
  const adj = storePriceAdjust();
  // jika masih ada markupPct lama & adjust 0, hormati pct (migrasi halus)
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
