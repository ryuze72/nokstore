/**
 * Store orders in Redis so history works across devices and admin can list them.
 * Firebase is optional/legacy — Redis is source of truth when available.
 */
import { getRedis, hasRedis } from "./redis";

export type StoreOrder = {
  id: string;
  userId: string;
  username: string;
  service: string;
  serviceName?: string;
  country?: number;
  phone?: string;
  activationId?: string;
  price: number;
  status: string;
  otp?: string;
  createdAt: string;
  updatedAt: string;
};

const LIST_KEY = "orders:list";
const USER_KEY = (userId: string) => `orders:user:${userId}`;
const MAX = 500;

declare global {
  // eslint-disable-next-line no-var
  var __nok_orders: StoreOrder[] | undefined;
}

function mem(): StoreOrder[] {
  if (!globalThis.__nok_orders) globalThis.__nok_orders = [];
  return globalThis.__nok_orders;
}

function rid() {
  return `o_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function parseOrder(s: unknown): StoreOrder | null {
  try {
    if (s == null) return null;
    if (typeof s === "object") {
      const o = s as StoreOrder;
      return o && typeof o.id === "string" ? o : null;
    }
    if (typeof s === "string") {
      const o = JSON.parse(s) as StoreOrder;
      return o && typeof o.id === "string" ? o : null;
    }
    return null;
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
    s.includes("OTP_SUCCESS")
  );
}

export function statusLabel(status?: string, otp?: string): string {
  if (otp && String(otp).trim()) return "Sukses OTP";
  const s = String(status || "").toUpperCase();
  if (s === "OTP_SUCCESS" || s === "DONE" || s === "STATUS_OK" || s === "OK") return "Sukses OTP";
  if (
    s.includes("EXPIRE") ||
    s.includes("TIMEOUT") ||
    s === "STATUS_CANCEL" ||
    s === "NO_CODE" ||
    s.includes("WAKTU")
  )
    return "Waktu habis";
  if (s === "REFUNDED") return "Refund";
  if (s === "CANCEL" || s === "CANCELLED") return "Dibatalkan";
  if (s === "WAIT_CODE" || s === "STATUS_WAIT_CODE" || s === "PENDING") return "Menunggu OTP";
  return status || "-";
}

export async function createOrder(input: {
  userId: string;
  username: string;
  service: string;
  serviceName?: string;
  country?: number;
  phone?: string;
  activationId?: string;
  price: number;
  status?: string;
}): Promise<StoreOrder> {
  const now = new Date().toISOString();
  const item: StoreOrder = {
    id: rid(),
    userId: String(input.userId).slice(0, 80),
    username: String(input.username || "").slice(0, 80),
    service: String(input.service || "").slice(0, 40),
    serviceName: input.serviceName ? String(input.serviceName).slice(0, 80) : undefined,
    country: input.country ? Number(input.country) : undefined,
    phone: input.phone ? String(input.phone).slice(0, 32) : undefined,
    activationId: input.activationId ? String(input.activationId).slice(0, 64) : undefined,
    price: Math.max(0, Math.round(Number(input.price) || 0)),
    status: String(input.status || "WAIT_CODE"),
    createdAt: now,
    updatedAt: now,
  };

  if (hasRedis()) {
    const r = getRedis()!;
    const raw = JSON.stringify(item);
    await r.lpush(LIST_KEY, raw);
    await r.ltrim(LIST_KEY, 0, MAX - 1);
    await r.lpush(USER_KEY(item.userId), raw);
    await r.ltrim(USER_KEY(item.userId), 0, 99);
    return item;
  }

  const arr = mem();
  arr.unshift(item);
  if (arr.length > MAX) arr.length = MAX;
  return item;
}

export async function listOrders(limit = 100): Promise<StoreOrder[]> {
  const n = Math.min(MAX, Math.max(1, limit));
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(LIST_KEY, 0, n - 1)) as unknown[];
      return (raw || []).map(parseOrder).filter(Boolean) as StoreOrder[];
    } catch (e) {
      console.error("[orders.list]", e);
      return [];
    }
  }
  return mem().slice(0, n);
}

export async function listOrdersByUser(userId: string, limit = 50): Promise<StoreOrder[]> {
  const n = Math.min(100, Math.max(1, limit));
  const uid = String(userId);
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(USER_KEY(uid), 0, n - 1)) as unknown[];
      return (raw || []).map(parseOrder).filter(Boolean) as StoreOrder[];
    } catch (e) {
      console.error("[orders.listUser]", e);
      return [];
    }
  }
  return mem().filter((o) => o.userId === uid).slice(0, n);
}

export async function findOrderByActivation(activationId: string): Promise<StoreOrder | null> {
  const aid = String(activationId || "");
  if (!aid) return null;
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(LIST_KEY, 0, MAX - 1)) as unknown[];
      const list = (raw || []).map(parseOrder).filter(Boolean) as StoreOrder[];
      return (
        list.find((o) => String(o.activationId || "") === aid || o.id === aid) || null
      );
    } catch (e) {
      console.error("[orders.find]", e);
      return null;
    }
  }
  return mem().find((o) => String(o.activationId || "") === aid || o.id === aid) || null;
}

export async function updateOrderByActivation(
  activationId: string,
  patch: Partial<Pick<StoreOrder, "status" | "otp" | "phone">>
): Promise<StoreOrder | null> {
  const aid = String(activationId);
  if (!aid) return null;

  const apply = (o: StoreOrder): StoreOrder => ({
    ...o,
    ...patch,
    updatedAt: new Date().toISOString(),
  });

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(LIST_KEY, 0, MAX - 1)) as unknown[];
      const list = (raw || []).map(parseOrder).filter(Boolean) as StoreOrder[];
      const idx = list.findIndex(
        (o) => String(o.activationId || "") === aid || o.id === aid
      );
      if (idx < 0) return null;
      list[idx] = apply(list[idx]);
      await r.del(LIST_KEY);
      if (list.length) {
        await r.rpush(LIST_KEY, ...list.map((x) => JSON.stringify(x)).reverse());
      }
      const uid = list[idx].userId;
      const userList = list.filter((o) => o.userId === uid).slice(0, 100);
      await r.del(USER_KEY(uid));
      if (userList.length) {
        await r.rpush(
          USER_KEY(uid),
          ...userList.map((x) => JSON.stringify(x)).reverse()
        );
      }
      return list[idx];
    } catch (e) {
      console.error("[orders.update]", e);
      return null;
    }
  }

  const arr = mem();
  const idx = arr.findIndex((o) => String(o.activationId || "") === aid || o.id === aid);
  if (idx < 0) return null;
  arr[idx] = apply(arr[idx]);
  return arr[idx];
}
