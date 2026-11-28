/**
 * Permanent deposit log in Redis (admin list + per-user history).
 * QRIS berlaku 155 menit; setelah itu status → GAGAL_BAYAR.
 * Satu trxId = satu baris. Riwayat user hanya milik userId itu.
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
const MAX = 500;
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

function dedupeByTrx(list: DepositLog[]): DepositLog[] {
  const seen = new Set<string>();
  const out: DepositLog[] = [];
  for (const item of list) {
    if (!item?.trxId || seen.has(item.trxId)) continue;
    seen.add(item.trxId);
    out.push(item);
  }
  return out;
}

/** Sisa waktu (ms). 0 = habis. */
export function qrisRemainingMs(item: {
  createdAt?: string;
  expiresAt?: string;
  status?: string;
}): number {
  const st = String(item.status || "").toUpperCase();
  if (st === "PAID" || st === "SUCCESS" || st === "GAGAL_BAYAR" || st === "EXPIRED" || st === "FAILED" || st === "MANUAL") {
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
  if (st === "PAID" || st === "SUCCESS" || st === "GAGAL_BAYAR" || st === "EXPIRED" || st === "FAILED" || st === "MANUAL") {
    return item;
  }
  if (qrisRemainingMs(item) <= 0) {
    return { ...item, status: "GAGAL_BAYAR" };
  }
  return item;
}

async function writeLists(list: DepositLog[], touchUserId?: string) {
  if (!hasRedis()) {
    const arr = mem();
    arr.length = 0;
    arr.push(...list.slice(0, MAX));
    return;
  }
  const r = getRedis()!;
  const trimmed = dedupeByTrx(list).slice(0, MAX);
  await r.del(LIST);
  if (trimmed.length) {
    await r.rpush(LIST, ...trimmed.map((x) => JSON.stringify(x)).reverse());
  }
  // Rebuild per-user lists for users present (or specific user)
  const uids = new Set<string>();
  if (touchUserId) uids.add(String(touchUserId));
  for (const x of trimmed) if (x.userId) uids.add(String(x.userId));
  for (const uid of uids) {
    const ul = trimmed.filter((x) => String(x.userId) === uid).slice(0, 50);
    await r.del(USER(uid));
    if (ul.length) {
      await r.rpush(USER(uid), ...ul.map((x) => JSON.stringify(x)).reverse());
    }
  }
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
    const existing = (await r.lrange(LIST, 0, MAX - 1)) as unknown[];
    const list = dedupeByTrx((existing || []).map(parse).filter(Boolean) as DepositLog[]);
    const idx = list.findIndex((x) => x.trxId === item.trxId);
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        ...item,
        createdAt: list[idx].createdAt,
        paidAt: list[idx].paidAt || item.paidAt,
      };
    } else {
      list.unshift(item);
    }
    await writeLists(list, item.userId);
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
  patch: Partial<Pick<DepositLog, "status" | "paidAt" | "payAmount" | "expiresAt" | "userId" | "username" | "amount" | "gateway">>
): Promise<void> {
  const tid = String(trxId);
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(LIST, 0, MAX - 1)) as unknown[];
      let list = dedupeByTrx((raw || []).map(parse).filter(Boolean) as DepositLog[]);
      const idx = list.findIndex((x) => x.trxId === tid);
      if (idx < 0) {
        // Upsert: transaksi paid tapi belum ada di log
        if (patch.status && /PAID|SUCCESS|MANUAL/i.test(String(patch.status))) {
          const item: DepositLog = {
            id: tid,
            trxId: tid,
            userId: String(patch.userId || ""),
            username: patch.username,
            amount: Math.round(Number(patch.amount || 0)),
            payAmount: patch.payAmount != null ? Math.round(Number(patch.payAmount)) : undefined,
            status: String(patch.status),
            gateway: String(patch.gateway || "kipay"),
            createdAt: new Date().toISOString(),
            paidAt: patch.paidAt || new Date().toISOString(),
          };
          if (item.userId) {
            list.unshift(item);
            await writeLists(list, item.userId);
          }
        }
        return;
      }
      list[idx] = { ...list[idx], ...patch };
      await writeLists(list, list[idx].userId);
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
      const raw = (await r.lrange(LIST, 0, MAX - 1)) as unknown[];
      list = dedupeByTrx((raw || []).map(parse).filter(Boolean) as DepositLog[]);
    } catch (e) {
      console.error("[deposit-log.list]", e);
      return [];
    }
  } else {
    list = dedupeByTrx(mem().slice(0, n));
  }
  const out: DepositLog[] = [];
  for (const item of list.slice(0, n)) {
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
      list = dedupeByTrx((raw || []).map(parse).filter(Boolean) as DepositLog[]);
      // Fallback: filter dari log global kalau user list kosong/kurang
      if (list.length < n) {
        const allRaw = (await r.lrange(LIST, 0, MAX - 1)) as unknown[];
        const fromGlobal = dedupeByTrx(
          ((allRaw || []).map(parse).filter(Boolean) as DepositLog[]).filter(
            (x) => String(x.userId) === uid
          )
        );
        const byId = new Map(list.map((x) => [x.trxId, x]));
        for (const x of fromGlobal) {
          if (!byId.has(x.trxId)) byId.set(x.trxId, x);
        }
        list = Array.from(byId.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        // rebuild user list agar next time lengkap
        if (list.length) {
          await r.del(USER(uid));
          await r.rpush(USER(uid), ...list.slice(0, 50).map((x) => JSON.stringify(x)).reverse());
        }
      }
    } catch {
      return [];
    }
  } else {
    list = dedupeByTrx(mem().filter((x) => x.userId === uid));
  }
  return list.slice(0, n).map(applyQrisExpiry);
}
