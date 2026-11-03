/**
 * Dompet toko (kredit dari top-up ByFast yang sudah paid).
 * Terpisah dari saldo Nokos (untuk bayar order nomor ke provider).
 *
 * Persist: memory + env STORE_WALLET (angka). Untuk multi-instance,
 * set STORE_WALLET di Vercel setelah ada perubahan besar, atau pakai DB nanti.
 */

declare global {
  // eslint-disable-next-line no-var
  var __nokstore_wallet: number | undefined;
  // eslint-disable-next-line no-var
  var __nokstore_credited: Set<string> | undefined;
}

function creditedSet(): Set<string> {
  if (!globalThis.__nokstore_credited) {
    globalThis.__nokstore_credited = new Set();
  }
  return globalThis.__nokstore_credited;
}

export function getWalletBalance(): number {
  if (typeof globalThis.__nokstore_wallet === "number") {
    return globalThis.__nokstore_wallet;
  }
  const fromEnv = Number(process.env.STORE_WALLET ?? 0);
  globalThis.__nokstore_wallet = Number.isFinite(fromEnv) ? Math.max(0, fromEnv) : 0;
  return globalThis.__nokstore_wallet;
}

export function setWalletBalance(n: number): number {
  globalThis.__nokstore_wallet = Math.max(0, Math.round(n));
  return globalThis.__nokstore_wallet;
}

/** Kredit sekali per trx_id (anti double). Return nominal yang dikredit, atau 0 jika sudah pernah. */
export function creditWallet(trxId: string, amount: number): {
  credited: number;
  balance: number;
  already: boolean;
} {
  const id = String(trxId || "").trim();
  const amt = Math.round(Number(amount) || 0);
  if (!id || amt <= 0) {
    return { credited: 0, balance: getWalletBalance(), already: false };
  }
  if (creditedSet().has(id)) {
    return { credited: 0, balance: getWalletBalance(), already: true };
  }
  creditedSet().add(id);
  const next = getWalletBalance() + amt;
  setWalletBalance(next);
  return { credited: amt, balance: next, already: false };
}

export function debitWallet(amount: number): {
  ok: boolean;
  balance: number;
  error?: string;
} {
  const amt = Math.round(Number(amount) || 0);
  const bal = getWalletBalance();
  if (amt <= 0) return { ok: false, balance: bal, error: "nominal invalid" };
  if (bal < amt) return { ok: false, balance: bal, error: "Saldo toko tidak cukup" };
  setWalletBalance(bal - amt);
  return { ok: true, balance: bal - amt };
}
