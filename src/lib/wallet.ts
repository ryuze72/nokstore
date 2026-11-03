/**
 * Dompet toko — kredit dari ByFast paid, debit dari order nomor.
 */

import * as byfast from "./byfast";

declare global {
  // eslint-disable-next-line no-var
  var __nokstore_wallet: number | undefined;
  // eslint-disable-next-line no-var
  var __nokstore_credited: Set<string> | undefined;
  // eslint-disable-next-line no-var
  var __nokstore_debited: number | undefined;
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

export function creditWallet(
  trxId: string,
  amount: number
): { credited: number; balance: number; already: boolean } {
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
  globalThis.__nokstore_debited = (globalThis.__nokstore_debited || 0) + amt;
  return { ok: true, balance: bal - amt };
}

/**
 * Tarik semua transaksi ByFast yang paid/success, kredit yang belum masuk.
 * Dipanggil saat getBalance supaya saldo selalu ikut ByFast.
 */
export async function syncWalletFromByfast(): Promise<{
  balance: number;
  newly_credited: number;
  paid_count: number;
}> {
  const list = await byfast.listTransactions();
  let newly = 0;
  let paidCount = 0;
  if (list.success && list.data) {
    for (const t of list.data) {
      const st = t.status;
      if (st === "success" || st === "paid" || st === "settlement") {
        // skip test 1 rupiah lama jika mau — tetap kredit semua paid
        if (t.amount < 100) continue; // abaikan tes Rp1
        paidCount++;
        const r = creditWallet(t.trx_id, t.amount);
        if (!r.already) newly += r.credited;
      }
    }
  }
  return {
    balance: getWalletBalance(),
    newly_credited: newly,
    paid_count: paidCount,
  };
}
