/**
 * Store profit markup — never zero.
 * Env MARKUP_PCT (e.g. 25). Floor 15% supaya selalu ada margin.
 */
export function storeMarkupPct(): number {
  const raw = Number(process.env.MARKUP_PCT ?? process.env.DEPOSIT_MARKUP_PCT ?? 25);
  const n = Number.isFinite(raw) ? raw : 25;
  return Math.max(15, n);
}

export function applyMarkup(base: number, pct = storeMarkupPct()): number {
  return Math.ceil(base * (1 + pct / 100));
}

export function markupAmount(base: number, pct = storeMarkupPct()): number {
  return applyMarkup(base, pct) - base;
}
