/**
 * Permanent deposit log.
 * - Satu key Redis per trxId (deposit:trx:{id}) — TIDAK dihapus saat list rebuild
 * - Index sorted-set untuk list admin / per-user
 * - PAID/MANUAL tidak pernah di-expire atau di-downgrade
 * - Status bisa di-refresh live dari Kipay via getTransaction(trxId)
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

const TRX = (id: string) => `deposit:trx:${id}`;
const IDX_ALL = "deposits:idx:all";
const IDX_PAID = "deposits:idx:paid";
const IDX_USER = (uid: string) => `deposits:idx:user:${uid}`;
/** legacy list key — masih dibaca sekali untuk migrasi */
const LEGACY_LIST = "deposits:log";
const LEGACY_USER = (uid: string) => `deposits:user:${uid}`;

export const QRIS_TTL_MS = 155 * 60 * 1000;
export const QRIS_TTL_MIN = 155;

const MAX_LIST = 5000;
const MAX_USER = 500;

declare global {
  // eslint-disable-next-line no-var
  var __nok_dep_map: Map<string, DepositLog> | undefined;
}

function memMap(): Map<string, DepositLog> {
  if (!globalThis.__nok_dep_map) globalThis.__nok_dep_map = new Map();
  return globalThis.__nok_dep_map;
}

function isPaidStatus(st: string): boolean {
  return /PAID|SUCCESS|MANUAL/i.test(String(st || ""));
}

function scoreOf(createdAt: string): number {
  const t = new Date(createdAt || 0).getTime();
  return Number.isFinite(t) ? t : Date.now();
}

function parseObj(s: unknown): DepositLog | null {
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

function fromHash(h: Record<string, string> | null | undefined): DepositLog | null {
  if (!h || !h.trxId) return null;
  return {
    id: h.id || h.trxId,
    trxId: h.trxId,
    userId: h.userId || "",
    username: h.username || undefined,
    amount: Math.round(Number(h.amount || 0)),
    payAmount: h.payAmount != null && h.payAmount !== "" ? Math.round(Number(h.payAmount)) : undefined,
    status: h.status || "PENDING",
    gateway: h.gateway || "kipay",
    createdAt: h.createdAt || new Date().toISOString(),
    paidAt: h.paidAt || undefined,
    expiresAt: h.expiresAt || undefined,
  };
}

function toHash(item: DepositLog): Record<string, string> {
  return {
    id: item.id || item.trxId,
    trxId: item.trxId,
    userId: item.userId || "",
    username: item.username || "",
    amount: String(item.amount || 0),
    payAmount: item.payAmount != null ? String(item.payAmount) : "",
    status: item.status || "PENDING",
    gateway: item.gateway || "kipay",
    createdAt: item.createdAt,
    paidAt: item.paidAt || "",
    expiresAt: item.expiresAt || "",
  };
}

export function qrisRemainingMs(item: {
  createdAt?: string;
  expiresAt?: string;
  status?: string;
}): number {
  const st = String(item.status || "").toUpperCase();
  if (isPaidStatus(st) || /GAGAL|EXPIRE|FAILED|CANCEL/i.test(st)) return 0;
  const created = new Date(item.createdAt || 0).getTime();
  const exp = item.expiresAt ? new Date(item.expiresAt).getTime() : created + QRIS_TTL_MS;
  if (!Number.isFinite(exp)) return 0;
  return Math.max(0, exp - Date.now());
}

export function applyQrisExpiry(item: DepositLog): DepositLog {
  if (isPaidStatus(item.status)) return item;
  if (/GAGAL|EXPIRE|FAILED|CANCEL/i.test(String(item.status || ""))) return item;
  if (qrisRemainingMs(item) <= 0) return { ...item, status: "GAGAL_BAYAR" };
  return item;
}

async function saveTrx(item: DepositLog): Promise<void> {
  const tid = String(item.trxId).slice(0, 80);
  item.trxId = tid;
  item.id = item.id || tid;

  if (!hasRedis()) {
    const m = memMap();
    const prev = m.get(tid);
    if (prev && isPaidStatus(prev.status) && !isPaidStatus(item.status)) {
      m.set(tid, { ...item, ...prev, status: prev.status, paidAt: prev.paidAt || item.paidAt });
    } else {
      m.set(tid, prev ? { ...prev, ...item } : item);
    }
    return;
  }

  const r = getRedis()!;
  const key = TRX(tid);
  const existing = await r.hgetall<Record<string, string>>(key);
  let final = item;
  if (existing && existing.trxId) {
    const prev = fromHash(existing)!;
    if (isPaidStatus(prev.status) && !isPaidStatus(item.status)) {
      final = {
        ...item,
        ...prev,
        status: prev.status,
        paidAt: prev.paidAt || item.paidAt,
        createdAt: prev.createdAt || item.createdAt,
      };
    } else {
      final = {
        ...prev,
        ...item,
        createdAt: prev.createdAt || item.createdAt,
        paidAt: item.paidAt || prev.paidAt,
      };
    }
  }

  await r.hset(key, toHash(final));
  // paid keys: NO expire. pending: long TTL so list survives
  if (isPaidStatus(final.status)) {
    try {
      await r.persist(key);
    } catch {
      /* ignore */
    }
  } else {
    // 30 hari untuk pending/gagal — cukup untuk audit
    try {
      await r.expire(key, 30 * 86400);
    } catch {
      /* ignore */
    }
  }

  const sc = scoreOf(final.createdAt);
  await r.zadd(IDX_ALL, { score: sc, member: tid });
  if (isPaidStatus(final.status)) {
    await r.zadd(IDX_PAID, { score: sc, member: tid });
  }
  if (final.userId) {
    await r.zadd(IDX_USER(String(final.userId)), { score: sc, member: tid });
  }
}

async function loadTrx(trxId: string): Promise<DepositLog | null> {
  const tid = String(trxId);
  if (!hasRedis()) return memMap().get(tid) || null;
  try {
    const h = await getRedis()!.hgetall<Record<string, string>>(TRX(tid));
    return fromHash(h);
  } catch {
    return null;
  }
}

/** Migrasi sekali dari list legacy deposits:log */
async function migrateLegacyIfNeeded(): Promise<void> {
  if (!hasRedis()) return;
  const r = getRedis()!;
  try {
    const flag = await r.get("deposits:migrated_v2");
    if (flag) return;
    const raw = (await r.lrange(LEGACY_LIST, 0, 2999)) as unknown[];
    let n = 0;
    for (const s of raw || []) {
      const item = parseObj(s);
      if (!item) continue;
      await saveTrx(item);
      n++;
    }
    await r.set("deposits:migrated_v2", String(n));
    console.log("[deposit-log] migrated legacy list:", n);
  } catch (e) {
    console.error("[deposit-log.migrate]", e);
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
  const item: DepositLog = {
    id: String(input.trxId).slice(0, 80),
    trxId: String(input.trxId).slice(0, 80),
    userId: String(input.userId).slice(0, 80),
    username: input.username ? String(input.username).slice(0, 80) : undefined,
    amount: Math.round(Number(input.amount) || 0),
    payAmount: input.payAmount != null ? Math.round(Number(input.payAmount)) : undefined,
    status: String(input.status || "PENDING"),
    gateway: String(input.gateway || "kipay"),
    createdAt: new Date(now).toISOString(),
    expiresAt: input.expiresAt || new Date(now + QRIS_TTL_MS).toISOString(),
  };
  if (isPaidStatus(item.status)) item.paidAt = new Date().toISOString();
  await saveTrx(item);
  return item;
}

export async function updateDepositLog(
  trxId: string,
  patch: Partial<
    Pick<
      DepositLog,
      | "status"
      | "paidAt"
      | "payAmount"
      | "expiresAt"
      | "userId"
      | "username"
      | "amount"
      | "gateway"
    >
  >
): Promise<void> {
  const tid = String(trxId);
  let prev = await loadTrx(tid);
  if (!prev) {
    if (patch.status && isPaidStatus(String(patch.status)) && patch.userId) {
      prev = {
        id: tid,
        trxId: tid,
        userId: String(patch.userId),
        username: patch.username,
        amount: Math.round(Number(patch.amount || 0)),
        payAmount: patch.payAmount != null ? Math.round(Number(patch.payAmount)) : undefined,
        status: String(patch.status),
        gateway: String(patch.gateway || "kipay"),
        createdAt: new Date().toISOString(),
        paidAt: patch.paidAt || new Date().toISOString(),
      };
      await saveTrx(prev);
    }
    return;
  }
  if (isPaidStatus(prev.status) && patch.status && !isPaidStatus(String(patch.status))) {
    const { status: _s, ...rest } = patch;
    await saveTrx({ ...prev, ...rest });
    return;
  }
  const next = { ...prev, ...patch };
  if (isPaidStatus(String(next.status)) && !next.paidAt) {
    next.paidAt = patch.paidAt || new Date().toISOString();
  }
  await saveTrx(next);
}

export async function listDeposits(limit = 200): Promise<DepositLog[]> {
  await migrateLegacyIfNeeded();
  const n = Math.min(MAX_LIST, Math.max(1, limit));

  if (!hasRedis()) {
    return Array.from(memMap().values())
      .sort((a, b) => scoreOf(b.createdAt) - scoreOf(a.createdAt))
      .slice(0, n)
      .map(applyQrisExpiry);
  }

  try {
    const r = getRedis()!;
    // newest first
    const ids = (await r.zrange(IDX_ALL, 0, n - 1, { rev: true })) as string[];
    const out: DepositLog[] = [];
    for (const id of ids || []) {
      const item = await loadTrx(String(id));
      if (!item) continue;
      const next = applyQrisExpiry(item);
      if (next.status === "GAGAL_BAYAR" && !isPaidStatus(item.status) && item.status !== "GAGAL_BAYAR") {
        try {
          await updateDepositLog(item.trxId, { status: "GAGAL_BAYAR" });
        } catch {
          /* ignore */
        }
      }
      out.push(next);
    }

    // Fallback: kalau index kosong, coba legacy list sekali
    if (!out.length) {
      const raw = (await r.lrange(LEGACY_LIST, 0, n - 1)) as unknown[];
      for (const s of raw || []) {
        const item = parseObj(s);
        if (!item) continue;
        await saveTrx(item);
        out.push(applyQrisExpiry(item));
      }
    }
    return out;
  } catch (e) {
    console.error("[deposit-log.list]", e);
    return [];
  }
}

export async function listDepositsByUser(userId: string, limit = 50): Promise<DepositLog[]> {
  await migrateLegacyIfNeeded();
  const n = Math.min(MAX_USER, Math.max(1, limit));
  const uid = String(userId);

  if (!hasRedis()) {
    return Array.from(memMap().values())
      .filter((x) => String(x.userId) === uid)
      .sort((a, b) => scoreOf(b.createdAt) - scoreOf(a.createdAt))
      .slice(0, n)
      .map(applyQrisExpiry);
  }

  try {
    const r = getRedis()!;
    let ids = (await r.zrange(IDX_USER(uid), 0, n - 1, { rev: true })) as string[];
    if (!ids?.length) {
      // fallback scan all index (capped)
      const all = (await r.zrange(IDX_ALL, 0, 999, { rev: true })) as string[];
      const found: string[] = [];
      for (const id of all || []) {
        const item = await loadTrx(String(id));
        if (item && String(item.userId) === uid) found.push(String(id));
        if (found.length >= n) break;
      }
      ids = found;
    }
    const out: DepositLog[] = [];
    for (const id of ids || []) {
      const item = await loadTrx(String(id));
      if (item) out.push(applyQrisExpiry(item));
    }
    return out.slice(0, n);
  } catch {
    return [];
  }
}

/** Ambil satu deposit by trxId (untuk sync Kipay) */
export async function getDepositByTrx(trxId: string): Promise<DepositLog | null> {
  return loadTrx(String(trxId));
}
