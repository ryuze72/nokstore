/**
 * Pending deposit (QRIS) — permanent di Redis
 * Auto-kredit saat status paid
 *
 * Float vs Nokos:
 * - Kalau saldo Nokos terbaca > 0 → batasi deposit agar total wallet user
 *   tidak melebihi saldo Nokos (plus buffer).
 * - Kalau saldo Nokos gagal terbaca / 0 (API aneh) → JANGAN blokir deposit;
 *   pakai maxDeposit dari settings saja. Order nomor tetap dicek saldo Nokos real-time.
 */
import { getRedis, hasRedis } from "./redis";
import { listUsers, creditUser } from "./user-store";
import * as nokos from "./nokos";
import { getSettings } from "./settings";

export type PendingDeposit = {
  trxId: string;
  userId: string;
  amount: number;
  createdAt: number;
  status: "pending" | "paid" | "expired";
};

const mem = new Map<string, PendingDeposit>();
const KEY = (trx: string) => `deposit:${trx}`;
const INDEX = "deposits:pending";

export async function totalUserBalances(): Promise<number> {
  const users = await listUsers();
  return users.reduce((s, u) => s + Number(u.balance || 0), 0);
}

export async function availableFloat(buffer = 2000): Promise<{
  nokosBalance: number;
  userTotal: number;
  available: number;
  buffer: number;
  known: boolean;
}> {
  const userTotal = await totalUserBalances();
  const nok = await nokos.getBalance();
  const conf = getSettings();

  if (!nok.success) {
    // API gagal → jangan kunci deposit
    return {
      nokosBalance: 0,
      userTotal,
      available: conf.maxDeposit,
      buffer,
      known: false,
    };
  }

  const nokosBalance = Number(nok.data?.balance ?? 0);

  // Saldo terbaca 0: bisa benar-benar kosong ATAU format respons beda.
  // Soft mode: izinkan deposit sampai max settings; order tetap gagal kalau Nokos kosong.
  if (nokosBalance <= 0) {
    return {
      nokosBalance: 0,
      userTotal,
      available: conf.maxDeposit,
      buffer,
      known: false,
    };
  }

  const available = Math.max(0, nokosBalance - userTotal - buffer);
  return { nokosBalance, userTotal, available, buffer, known: true };
}

export async function bindDeposit(
  trxId: string,
  userId: string,
  amount: number
) {
  const rec: PendingDeposit = {
    trxId,
    userId,
    amount: Math.round(amount),
    createdAt: Date.now(),
    status: "pending",
  };
  mem.set(trxId, rec);
  if (hasRedis()) {
    const r = getRedis()!;
    await r.hset(KEY(trxId), {
      userId: rec.userId,
      amount: String(rec.amount),
      createdAt: String(rec.createdAt),
      status: rec.status,
    });
    await r.sadd(INDEX, trxId);
    await r.expire(KEY(trxId), 7200);
  }
}

export async function getDeposit(trxId: string): Promise<PendingDeposit | null> {
  if (hasRedis()) {
    const r = getRedis()!;
    const data = await r.hgetall<Record<string, string>>(KEY(trxId));
    if (data && data.userId) {
      return {
        trxId,
        userId: data.userId,
        amount: Number(data.amount || 0),
        createdAt: Number(data.createdAt || 0),
        status: (data.status as PendingDeposit["status"]) || "pending",
      };
    }
  }
  return mem.get(trxId) || null;
}

export async function markDepositPaid(trxId: string) {
  if (hasRedis()) {
    const r = getRedis()!;
    await r.hset(KEY(trxId), { status: "paid" });
    await r.srem(INDEX, trxId);
  }
  const m = mem.get(trxId);
  if (m) {
    m.status = "paid";
    mem.set(trxId, m);
  }
}

export async function autoCreditIfPaid(
  trxId: string,
  fallbackAmount?: number
): Promise<{
  credited: number;
  already: boolean;
  balance?: number;
  userId?: string;
  error?: string;
}> {
  const pending = await getDeposit(trxId);
  const amount = Number(pending?.amount || fallbackAmount || 0);
  const userId = pending?.userId;
  if (!userId || amount <= 0) {
    return {
      credited: 0,
      already: false,
      error: "Deposit tidak terikat ke user (login & buat QRIS ulang)",
    };
  }
  const r = await creditUser(userId, amount, "deposit", trxId);
  if (r.success) {
    await markDepositPaid(trxId);
    return {
      credited: r.already ? 0 : amount,
      already: Boolean(r.already),
      balance: r.balance,
      userId,
    };
  }
  return { credited: 0, already: false, error: r.error, userId };
}
