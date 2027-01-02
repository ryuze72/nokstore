/**
 * Pending deposit (QRIS) — permanent di Redis
 * Auto-kredit saat status paid + bonus tier dari settings
 *
 * PENTING:
 * - Saldo user = hasil deposit di toko saja
 * - User TIDAK boleh belanja melebihi saldo deposit mereka
 * - Saldo Nokos (API) hanya modal admin, BUKAN saldo user
 * - Deposit LUNAS (paid) TIDAK BOLEH dihapus / di-expire
 */
import { getRedis, hasRedis } from "./redis";
import { listUsers, creditUser } from "./user-store";
import { calcDepositBonus, loadSettings } from "./settings";
import { grantFreeNokosOnDeposit } from "./event-free-nokos";
import { updateDepositLog } from "./deposit-log";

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
/** TTL bind pending: 30 hari (bukan 24 jam) — webhook/Kipay telat masih bisa dilacak */
const BIND_TTL_SEC = 30 * 86400;
/** Setelah lunas: simpan permanen (1 tahun, renew saat dibaca) */
const PAID_TTL_SEC = 365 * 86400;

export async function totalUserBalances(): Promise<number> {
  const users = await listUsers();
  return users.reduce((s, u) => s + Number(u.balance || 0), 0);
}

/** Info saja — tidak membatasi deposit user */
export async function availableFloat(): Promise<{
  nokosBalance: number;
  userTotal: number;
  available: number;
  buffer: number;
  known: boolean;
}> {
  const userTotal = await totalUserBalances();
  return {
    nokosBalance: 0,
    userTotal,
    available: Number.MAX_SAFE_INTEGER,
    buffer: 0,
    known: false,
  };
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
    await r.expire(KEY(trxId), BIND_TTL_SEC);
  }
}

export async function getDeposit(trxId: string): Promise<PendingDeposit | null> {
  if (hasRedis()) {
    const r = getRedis()!;
    const data = await r.hgetall<Record<string, string>>(KEY(trxId));
    if (data && data.userId) {
      const st = String(data.status || "pending");
      try {
        await r.expire(KEY(trxId), st === "paid" ? PAID_TTL_SEC : BIND_TTL_SEC);
      } catch {
        /* ignore */
      }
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
    await r.expire(KEY(trxId), PAID_TTL_SEC);
  }
  const m = mem.get(trxId);
  if (m) {
    m.status = "paid";
    mem.set(trxId, m);
  }
}

/** Kredit otomatis ke user saat paid (idempotent) + bonus tier */
export async function autoCreditIfPaid(
  trxId: string,
  fallbackAmount?: number
): Promise<{
  credited: number;
  already: boolean;
  balance?: number;
  userId?: string;
  bonus?: number;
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

  const settings = await loadSettings();
  const bonus = calcDepositBonus(amount, settings.bonusTiers);
  const total = amount + bonus;

  const r = await creditUser(userId, total, "deposit", trxId);
  if (r.success) {
    await markDepositPaid(trxId);
    try {
      await updateDepositLog(trxId, {
        status: "PAID",
        paidAt: new Date().toISOString(),
        userId,
        amount,
      });
    } catch {
      /* ignore */
    }
    if (!r.already) {
      try {
        await grantFreeNokosOnDeposit({
          userId,
          amount,
        });
      } catch (e) {
        console.error("[deposit] free-nokos event", e);
      }
      // Referral deposit commission to inviter (idempotent via trxId)
      if (settings.referralEnabled && settings.referralBonusPct > 0 && hasRedis()) {
        try {
          const redis = getRedis()!;
          const inviterId = await redis.hget<string>(`user:${userId}`, "referredBy");
          const commission = Math.floor((amount * settings.referralBonusPct) / 100);
          if (inviterId && inviterId !== userId && commission > 0) {
            await creditUser(
              String(inviterId),
              commission,
              "referral_deposit_bonus",
              trxId
            );
          }
        } catch (e) {
          console.error("[deposit] referral bonus", e);
        }
      }
    }
    return {
      credited: r.already ? 0 : total,
      already: Boolean(r.already),
      balance: r.balance,
      userId,
      bonus: r.already ? 0 : bonus,
    };
  }
  return { credited: 0, already: false, error: r.error, userId };
}
