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
const USER_KEY = (uid: string) => `orders:user:${uid}`;
const MAX = 2000;

function rid() {
  return `o_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

let memOrders: StoreOrder[] | null = null;
function mem(): StoreOrder[] {
  if (!memOrders) memOrders = [];
  return memOrders;
}

export async function findOrderByActivation(activationId: string): Promise<StoreOrder | null> {
  const id = String(activationId || "");
  if (!id) return null;
  try {
    if (hasRedis()) {
      const r = getRedis()!;
      const rows = await r.lrange(LIST_KEY, 0, 499);
      for (const raw of rows) {
        try {
          const o = JSON.parse(raw) as StoreOrder;
          if (o && String(o.activationId || "") === id) return o;
        } catch {
          /* skip */
        }
      }
      return null;
    }
    const o = mem().find((x) => String(x.activationId || "") === id);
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

export async function updateOrderByActivation(
  activationId: string,
  patch: Partial<StoreOrder>
): Promise<StoreOrder | null> {
  const id = String(activationId || "");
  if (!id) return null;
  const now = new Date().toISOString();

  if (hasRedis()) {
    const r = getRedis()!;
    const rows = await r.lrange(LIST_KEY, 0, 499);
    for (let i = 0; i < rows.length; i++) {
      try {
        const o = JSON.parse(rows[i]) as StoreOrder;
        if (String(o.activationId || "") !== id) continue;
        const next = { ...o, ...patch, updatedAt: now };
        const serialized = JSON.stringify(next);
        await r.lset(LIST_KEY, i, serialized);

        // Juga perbarui riwayat per-user agar status/OTP tampil akurat di akun user
        if (o.userId) {
          const uKey = USER_KEY(o.userId);
          const uRows = await r.lrange(uKey, 0, 99);
          for (let j = 0; j < uRows.length; j++) {
            try {
              const uo = JSON.parse(uRows[j]) as StoreOrder;
              if (String(uo.activationId || "") === id) {
                await r.lset(uKey, j, serialized);
                break;
              }
            } catch {
              /* skip */
            }
          }
        }
        return next;
      } catch {
        /* skip */
      }
    }
    return null;
  }

  const arr = mem();
  const idx = arr.findIndex((x) => String(x.activationId || "") === id);
  if (idx < 0) return null;
  arr[idx] = { ...arr[idx], ...patch, updatedAt: now };
  return arr[idx];
}

export async function listOrders(limit = 100): Promise<StoreOrder[]> {
  const n = Math.min(Math.max(1, limit), 500);
  if (hasRedis()) {
    const r = getRedis()!;
    const rows = await r.lrange(LIST_KEY, 0, n - 1);
    const out: StoreOrder[] = [];
    for (const raw of rows) {
      try {
        out.push(JSON.parse(raw) as StoreOrder);
      } catch {
        /* skip */
      }
    }
    return out;
  }
  return mem().slice(0, n);
}

export async function listOrdersByUser(userId: string, limit = 50): Promise<StoreOrder[]> {
  const uid = String(userId || "");
  const n = Math.min(Math.max(1, limit), 100);
  if (!uid) return [];
  if (hasRedis()) {
    const r = getRedis()!;
    const rows = await r.lrange(USER_KEY(uid), 0, n - 1);
    const out: StoreOrder[] = [];
    for (const raw of rows) {
      try {
        out.push(JSON.parse(raw) as StoreOrder);
      } catch {
        /* skip */
      }
    }
    return out;
  }
  return mem().filter((o) => o.userId === uid).slice(0, n);
}
