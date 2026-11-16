/**
 * Permanent deposit log in Redis (admin list + per-user history).
 * Separate from pending QRIS bind (deposits.ts).
 */
import { getRedis, hasRedis } from "./redis";

export type DepositLog = {
  id: string;
  trxId: string;
  userId: string;
  username?: string;
  amount: number;
  payAmount?: number;
  status: string;
  gateway: string;
  createdAt: string;
  paidAt?: string;
};

const LIST = "deposits:log";
const USER = (uid: string) => `deposits:user:${uid}`;
const MAX = 300;

declare global {
  // eslint-disable-next-line no-var
  var __nok_dep_log: DepositLog[] | undefined;
}

function mem(): DepositLog[] {
  if (!globalThis.__nok_dep_log) globalThis.__nok_dep_log = [];
  return globalThis.__nok_dep_log;
}

function parse(s: unknown): DepositLog | null {
  try {
    if (s == null) return null;
    if (typeof s === "object") {
      const o = s as DepositLog;
      return o && o.trxId ? o : null;
    }
    if (typeof s === "string") {
      const o = JSON.parse(s) as DepositLog;
      return o && o.trxId ? o : null;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export async function logDeposit(input: {
  trxId: string;
  userId: string;
  username?: string;
  amount: number;
  payAmount?: number;
  status?: string;
  gateway?: string;
}): Promise<DepositLog> {
  const now = new Date().toISOString();
  const item: DepositLog = {
    id: input.trxId,
    trxId: String(input.trxId).slice(0, 80),
    userId: String(input.userId).slice(0, 80),
    username: input.username ? String(input.username).slice(0, 80) : undefined,
    amount: Math.round(Number(input.amount) || 0),
    payAmount: input.payAmount != null ? Math.round(Number(input.payAmount)) : undefined,
    status: String(input.status || "PENDING"),
    gateway: String(input.gateway || "kipay"),
    createdAt: now,
  };

  if (hasRedis()) {
    const r = getRedis()!;
    const raw = JSON.stringify(item);
    await r.lpush(LIST, raw);
    await r.ltrim(LIST, 0, MAX - 1);
    await r.lpush(USER(item.userId), raw);
    await r.ltrim(USER(item.userId), 0, 49);
    return item;
  }

  const arr = mem();
  arr.unshift(item);
  if (arr.length > MAX) arr.length = MAX;
  return item;
}

export async function updateDepositLog(
  trxId: string,
  patch: Partial<Pick<DepositLog, "status" | "paidAt" | "payAmount">>
): Promise<void> {
  const tid = String(trxId);
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(LIST, 0, MAX - 1)) as unknown[];
      const list = (raw || []).map(parse).filter(Boolean) as DepositLog[];
      const idx = list.findIndex((x) => x.trxId === tid);
      if (idx < 0) return;
      list[idx] = { ...list[idx], ...patch };
      await r.del(LIST);
      if (list.length) {
        await r.rpush(LIST, ...list.map((x) => JSON.stringify(x)).reverse());
      }
      const uid = list[idx].userId;
      const ul = list.filter((x) => x.userId === uid).slice(0, 50);
      await r.del(USER(uid));
      if (ul.length) {
        await r.rpush(USER(uid), ...ul.map((x) => JSON.stringify(x)).reverse());
      }
    } catch (e) {
      console.error("[deposit-log.update]", e);
    }
    return;
  }
  const arr = mem();
  const i = arr.findIndex((x) => x.trxId === tid);
  if (i >= 0) arr[i] = { ...arr[i], ...patch };
}

export async function listDeposits(limit = 100): Promise<DepositLog[]> {
  const n = Math.min(MAX, Math.max(1, limit));
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(LIST, 0, n - 1)) as unknown[];
      return (raw || []).map(parse).filter(Boolean) as DepositLog[];
    } catch (e) {
      console.error("[deposit-log.list]", e);
      return [];
    }
  }
  return mem().slice(0, n);
}

export async function listDepositsByUser(userId: string, limit = 50): Promise<DepositLog[]> {
  const n = Math.min(50, Math.max(1, limit));
  const uid = String(userId);
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(USER(uid), 0, n - 1)) as unknown[];
      return (raw || []).map(parse).filter(Boolean) as DepositLog[];
    } catch {
      return [];
    }
  }
  return mem().filter((x) => x.userId === uid).slice(0, n);
}
