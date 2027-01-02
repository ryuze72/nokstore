/**
 * Store orders in Redis so history works across devices and admin can list them.
 * Canonical per-order key `order:act:{activationId}` eliminates lrange+lset race conditions
 * where concurrent lpush calls previously shifted list indices and overwrote other users' orders.
 */
import { getRedis, hasRedis } from "./redis";

export type StoreOrder = {
  id: string;
  userId: string;
  username: string;
  service: string;
  serviceName?: string;
  country?: number;
  countryName?: string;
  phone?: string;
  activationId?: string;
  price: number;
  status: string;
  otp?: string;
  freeEvent?: boolean;
  supplier?: string;
  expiresAt?: string;
  refunded?: boolean;
  createdAt: string;
  updatedAt: string;
};

const LIST_KEY = "orders:list";
const USER_KEY = (uid: string) => `orders:user:${uid}`;
const ACT_KEY = (actId: string) => `order:act:${actId}`;
const MAX = 2000;
const ORDER_TTL_SEC = 180 * 86400; // 180 hari

function rid() {
  return `o_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Upstash sering return object sudah di-parse, bukan string */
function parseOrder(raw: unknown): StoreOrder | null {
  try {
    if (raw == null) return null;
    if (typeof raw === "object") {
      const o = raw as StoreOrder;
      if (o && typeof o.id === "string") return o;
      return null;
    }
    if (typeof raw === "string") {
      const o = JSON.parse(raw) as StoreOrder;
      if (o && typeof o.id === "string") return o;
    }
    return null;
  } catch {
    return null;
  }
}

let memOrders: StoreOrder[] | null = null;
function mem(): StoreOrder[] {
  if (!memOrders) memOrders = [];
  return memOrders;
}

/** Overlay list items with latest canonical per-activationId snapshots in one batched mget. */
async function hydrateFromCanonical(items: StoreOrder[]): Promise<StoreOrder[]> {
  if (!items.length || !hasRedis()) return items;
  try {
    const r = getRedis()!;
    const keys: string[] = [];
    const idxMap: number[] = [];
    for (let i = 0; i < items.length; i++) {
      const act = items[i]?.activationId;
      if (act) {
        keys.push(ACT_KEY(String(act)));
        idxMap.push(i);
      }
    }
    if (!keys.length) return items;
    const latest = (await r.mget(...keys)) as unknown[];
    const out = items.slice();
    for (let k = 0; k < idxMap.length; k++) {
      const parsed = parseOrder(latest?.[k]);
      if (parsed) {
        const origIdx = idxMap[k]!;
        out[origIdx] = { ...out[origIdx]!, ...parsed };
      }
    }
    return out;
  } catch {
    return items;
  }
}

export async function findOrderByActivation(activationId: string): Promise<StoreOrder | null> {
  const id = String(activationId || "").trim();
  if (!id) return null;
  try {
    if (hasRedis()) {
      const r = getRedis()!;
      // 1) O(1) direct lookup in canonical key (works even beyond 500 recent orders)
      const direct = parseOrder(await r.get(ACT_KEY(id)));
      if (direct) return direct;

      // 2) Fallback scan legacy list for older orders created prior to canonical key
      const rows = (await r.lrange(LIST_KEY, 0, 999)) as unknown[];
      for (const raw of rows) {
        const o = parseOrder(raw);
        if (o && (String(o.activationId || "") === id || String(o.id) === id)) {
          // Backfill canonical key for fast future lookups
          try {
            await r.set(ACT_KEY(String(o.activationId || o.id)), JSON.stringify(o), {
              ex: ORDER_TTL_SEC,
            });
          } catch {
            /* ignore */
          }
          return o;
        }
      }
      return null;
    }
    const o = mem().find((x) => String(x.activationId || "") === id || String(x.id) === id);
    return o && typeof o.id === "string" ? o : null;
  } catch {
    return null;
  }
}

/** OTP sudah diterima — tidak boleh refund */
export function isOtpReceived(o: { status?: string; otp?: string } | null | undefined): boolean {
  if (!o) return false;
  if (o.otp && String(o.otp).trim()) return true;
  const s = String(o.status || "").toUpperCase();
  return (
    s === "OTP_SUCCESS" ||
    s === "DONE" ||
    s === "STATUS_OK" ||
    s === "OK" ||
    s === "SUCCESS" ||
    s === "OTP_RECEIVED" ||
    s === "COMPLETED" ||
    s.includes("OTP_SUCCESS")
  );
}

/** Order sudah dibatalkan atau direfund sebelumnya */
export function isOrderAlreadyRefundedOrCanceled(
  o: { status?: string; refunded?: boolean } | null | undefined
): boolean {
  if (!o) return false;
  if (o.refunded) return true;
  const s = String(o.status || "").toUpperCase();
  return (
    s === "CANCEL" ||
    s === "CANCELLED" ||
    s === "CANCELED" ||
    s === "STATUS_CANCEL" ||
    s === "REFUNDED"
  );
}

export function statusLabel(status?: string, otp?: string): string {
  if (otp && String(otp).trim()) return "Sukses OTP";
  const s = String(status || "").toUpperCase();
  if (
    s === "OTP_SUCCESS" ||
    s === "DONE" ||
    s === "STATUS_OK" ||
    s === "OK" ||
    s === "OTP_RECEIVED" ||
    s === "COMPLETED"
  )
    return "Sukses OTP";
  if (
    s.includes("EXPIRE") ||
    s.includes("TIMEOUT") ||
    s === "STATUS_CANCEL" ||
    s === "NO_CODE" ||
    s.includes("WAKTU")
  )
    return "Waktu habis";
  if (s === "REFUNDED") return "Refund";
  if (s === "CANCEL" || s === "CANCELLED" || s === "CANCELED") return "Dibatalkan";
  if (
    s === "WAIT_CODE" ||
    s === "STATUS_WAIT_CODE" ||
    s === "PENDING" ||
    s === "WAIT" ||
    s === "ACTIVE"
  )
    return "Menunggu OTP";
  return status || "-";
}

export async function createOrder(input: {
  userId: string;
  username: string;
  service: string;
  serviceName?: string;
  country?: number;
  countryName?: string;
  phone?: string;
  activationId?: string;
  price: number;
  status?: string;
  freeEvent?: boolean;
  supplier?: string;
  expiresAt?: string;
}): Promise<StoreOrder> {
  const now = new Date().toISOString();
  const item: StoreOrder = {
    id: rid(),
    userId: String(input.userId).slice(0, 80),
    username: String(input.username || "").slice(0, 80),
    service: String(input.service || "").slice(0, 60),
    serviceName: input.serviceName ? String(input.serviceName).slice(0, 80) : undefined,
    country: input.country != null ? Number(input.country) : undefined,
    countryName: input.countryName ? String(input.countryName).slice(0, 80) : undefined,
    phone: input.phone ? String(input.phone).slice(0, 32) : undefined,
    activationId: input.activationId ? String(input.activationId).slice(0, 64) : undefined,
    price: Math.max(0, Math.round(Number(input.price) || 0)),
    status: String(input.status || "WAIT_CODE"),
    freeEvent: Boolean(input.freeEvent) || undefined,
    supplier: input.supplier ? String(input.supplier).slice(0, 32) : undefined,
    expiresAt: input.expiresAt ? String(input.expiresAt).slice(0, 40) : undefined,
    createdAt: now,
    updatedAt: now,
  };

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = JSON.stringify(item);
      if (item.activationId) {
        await r.set(ACT_KEY(item.activationId), raw, { ex: ORDER_TTL_SEC });
      }
      await r.lpush(LIST_KEY, raw);
      await r.ltrim(LIST_KEY, 0, MAX - 1);
      await r.lpush(USER_KEY(item.userId), raw);
      await r.ltrim(USER_KEY(item.userId), 0, 99);
      return item;
    } catch (e) {
      console.error("[orders.create] redis", e);
    }
  }

  const arr = mem();
  arr.unshift(item);
  if (arr.length > MAX) arr.length = MAX;
  return item;
}

export async function updateOrderByActivation(
  activationId: string,
  patch: Partial<StoreOrder>
): Promise<StoreOrder | null> {
  const id = String(activationId || "").trim();
  if (!id) return null;
  const now = new Date().toISOString();

  if (hasRedis()) {
    const r = getRedis()!;
    const existing = await findOrderByActivation(id);
    if (!existing) return null;
    const next: StoreOrder = { ...existing, ...patch, updatedAt: now };
    const canonicalId = String(next.activationId || id);
    // Atomic key write — immune to lpush index shifting in LIST_KEY / USER_KEY
    await r.set(ACT_KEY(canonicalId), JSON.stringify(next), { ex: ORDER_TTL_SEC });
    return next;
  }

  const arr = mem();
  const idx = arr.findIndex((x) => String(x.activationId || "") === id || String(x.id) === id);
  if (idx < 0) return null;
  arr[idx] = { ...arr[idx]!, ...patch, updatedAt: now };
  return arr[idx]!;
}

export async function listOrders(limit = 100): Promise<StoreOrder[]> {
  const n = Math.min(Math.max(1, limit), 1000);
  if (hasRedis()) {
    const r = getRedis()!;
    const rows = (await r.lrange(LIST_KEY, 0, n - 1)) as unknown[];
    const out: StoreOrder[] = [];
    for (const raw of rows) {
      const o = parseOrder(raw);
      if (o) out.push(o);
    }
    return hydrateFromCanonical(out);
  }
  return mem().slice(0, n);
}

export async function listOrdersByUser(userId: string, limit = 50): Promise<StoreOrder[]> {
  const uid = String(userId || "");
  const n = Math.min(Math.max(1, limit), 100);
  if (!uid) return [];
  if (hasRedis()) {
    const r = getRedis()!;
    const rows = (await r.lrange(USER_KEY(uid), 0, n - 1)) as unknown[];
    const out: StoreOrder[] = [];
    for (const raw of rows) {
      const o = parseOrder(raw);
      if (o) out.push(o);
    }
    return hydrateFromCanonical(out);
  }
  return mem().filter((o) => o.userId === uid).slice(0, n);
}
