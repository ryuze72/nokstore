/**
 * Markup toko opsional.
 * Default 0 — biarkan fee/admin diatur di dashboard ByFast,
 * jangan double charge di sisi web.
 *
 * Set env MARKUP_PCT kalau mau tambah margin di atas nominal user
 * (contoh: 5 = +5%). Tidak ada minimum paksa.
 */
export function storeMarkupPct(): number {
  const raw = Number(process.env.MARKUP_PCT ?? process.env.DEPOSIT_MARKUP_PCT ?? 0);
  if (!Number.isFinite(raw) || raw < 0) return 0;
  // cap biar tidak kelewatan (opsional)
  return Math.min(raw, 100);
}

export function applyMarkup(base: number, pct = storeMarkupPct()): number {
  if (!pct) return Math.round(base);
  return Math.ceil(base * (1 + pct / 100));
}

export function markupAmount(base: number, pct = storeMarkupPct()): number {
  return applyMarkup(base, pct) - Math.round(base);
}
