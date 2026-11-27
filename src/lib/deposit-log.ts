/**
 * Permanent deposit log in Redis (admin list + per-user history).
 * QRIS berlaku 155 menit; setelah itu status → GAGAL_BAYAR.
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
  expiresAt?: string;
};

const LIST = "deposits:log";
const USER = (uid: string) => `deposits:user:${uid}`;
const MAX = 300;
/** QRIS timeout: 155 menit */
export const QRIS_TTL_MS = 155 * 60 * 1000;
export const QRIS_TTL_MIN = 155;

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

/** Sisa waktu (ms). 0 = habis. */
export function qrisRemainingMs(item: {
  createdAt?: string;
  expiresAt?: string;
  status?: string;
}): number {
  const st = String(item.status || "").toUpperCase();
  if (st === "PAID" || st === "SUCCESS" || st === "GAGAL_BAYAR" || st === "EXPIRED" || st === "FAILED") {
    return 0;
  }
  const created = new Date(item.createdAt || 0).getTime();
  const exp = item.expiresAt
    ? new Date(item.expiresAt).getTime()
    : created + QRIS_TTL_MS;
  if (!Number.isFinite(exp)) return 0;
  return Math.max(0, exp - Date.now());
}

/** PENDING lewat 155 menit → GAGAL_BAYAR */
export function applyQrisExpiry(item: DepositLog): DepositLog {
  const st = String(item.status || "").toUpperCase();
  if (st === "PAID" || st === "SUCCESS" || st === "GAGAL_BAYAR" || st === "EXPIRED" || st === "FAILED") {
    return item;
  }
  if (qrisRemainingMs(item) <= 0) {
    return { ...item, status: "GAGAL_BAYAR" };
  }
  return item;
}

export async function logDeposit(input: {
  trxId: string;
  userId: string;
  username?: string;
  amount: number;
  payAmount?: number;
  status?: string;
  gateway?: string;
  expiresAt?: string;
}): Promise<DepositLog> {
  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt =
    input.expiresAt || new Date(now + QRIS_TTL_MS).toISOString();
  const item: DepositLog = {
    id: input.trxId,
    trxId: String(input.trxId).slice(0, 80),
    userId: String(input.userId).slice(0, 80),
    username: input.username ? String(input.username).slice(0, 80) : undefined,
    amount: Math.round(Number(input.amount) || 0),
    payAmount: input.payAmount != null ? Math.round(Number(input.payAmount)) : undefined,
    status: String(input.status || "PENDING"),
    gateway: String(input.gateway || "kipay"),
    createdAt,
    expiresAt,
  };

  if (hasRedis()) {
    const r = getRedis()!;
    const raw = JSON.stringify(item);
    // Cek apakah trxId sudah ada — update, jangan push baru
    const existing = (await r.lrange(LIST, 0, MAX - 1)) as unknown[];
    const list = (existing || []).map(parse).filter(Boolean) as DepositLog[];
    const idx = list.findIndex((x) => x.trxId === item.trxId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...item, createdAt: list[idx].createdAt };
    } else {
      list.unshift(item);
    }
    const trimmed = list.slice(0, MAX);
    await r.del(LIST);
    if (trimmed.length) await r.rpush(LIST, ...trimmed.map((x) => JSON.stringify(x)).reverse());
    // User list
    const ul = trimmed.filter((x) => x.userId === item.userId).slice(0, 50);
    await r.del(USER(item.userId));
    if (ul.length) await r.rpush(USER(item.userId), ...ul.map((x) => JSON.stringify(x)).reverse());
    return item;
  }

  const arr = mem();
  const mi = arr.findIndex((x) => x.trxId === item.trxId);
  if (mi >= 0) arr[mi] = { ...arr[mi], ...item, createdAt: arr[mi].createdAt };
  else arr.unshift(item);
  if (arr.length > MAX) arr.length = MAX;
  return item;
}

export async function updateDepositLog(
  trxId: string,
  patch: Partial<Pick<DepositLog, "status" | "paidAt" | "payAmount" | "expiresAt">>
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
  let list: DepositLog[] = [];
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(LIST, 0, n - 1)) as unknown[];
      list = (raw || []).map(parse).filter(Boolean) as DepositLog[];
    } catch (e) {
      console.error("[deposit-log.list]", e);
      return [];
    }
  } else {
    list = mem().slice(0, n);
  }
  const seen = new Set<string>();
  const out: DepositLog[] = [];
  for (const item of list) {
    if (seen.has(item.trxId)) continue;
    seen.add(item.trxId);
    const next = applyQrisExpiry(item);
    if (next.status === "GAGAL_BAYAR" && item.status !== "GAGAL_BAYAR") {
      try {
        await updateDepositLog(item.trxId, { status: "GAGAL_BAYAR" });
      } catch {
        /* ignore */
      }
    }
    out.push(next);
  }
  return out;
}

export async function listDepositsByUser(userId: string, limit = 50): Promise<DepositLog[]> {
  const n = Math.min(50, Math.max(1, limit));
  const uid = String(userId);
  let list: DepositLog[] = [];
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(USER(uid), 0, n - 1)) as unknown[];
      list = (raw || []).map(parse).filter(Boolean) as DepositLog[];
    } catch {
      return [];
    }
  } else {
    list = mem().filter((x) => x.userId === uid).slice(0, n);
  }
  const seen = new Set<string>();
  return list.filter((x) => {
    if (seen.has(x.trxId)) return false;
    seen.add(x.trxId);
    return true;
  }).map(applyQrisExpiry);
}
