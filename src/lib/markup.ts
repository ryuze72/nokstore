import { getSettings } from "./settings";

/** Markup toko dari admin settings (default 0). */
export function storeMarkupPct(): number {
  return getSettings().markup_pct;
}

export function applyMarkup(base: number, pct = storeMarkupPct()): number {
  if (!pct) return Math.round(base);
  return Math.ceil(base * (1 + pct / 100));
}

export function markupAmount(base: number, pct = storeMarkupPct()): number {
  return applyMarkup(base, pct) - Math.round(base);
}
