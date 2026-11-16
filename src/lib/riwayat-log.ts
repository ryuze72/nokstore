/**
 * Riwayat NokosReceh — log otomatis ke Redis
 * Folder repo: /riwayat-nokosreceh/*.json (struktur)
 * Live: keys riwayat:orders | topup | auth | ledger | events
 */
import { getRedis, hasRedis } from "./redis";

export type RiwayatEvent = {
  id: string;
  type: string;
  at: string;
  userId?: string;
  username?: string;
  data?: Record<string, unknown>;
};

const MAX = 500;

const KEY = {
  orders: "riwayat:orders",
  purchases: "riwayat:purchases",
  topup: "riwayat:topup",
  auth: "riwayat:auth",
  ledger: "riwayat:ledger",
  events: "riwayat:events",
} as const;

export type RiwayatBucket = keyof typeof KEY;

declare global {
  // eslint-disable-next-line no-var
  var __nok_riwayat: Record<string, RiwayatEvent[]> | undefined;
}

function mem(): Record<string, RiwayatEvent[]> {
  if (!globalThis.__nok_riwayat) globalThis.__nok_riwayat = {};
  return globalThis.__nok_riwayat;
}

function rid(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function push(bucket: RiwayatBucket, ev: RiwayatEvent) {
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = JSON.stringify(ev);
      await r.lpush(KEY[bucket], raw);
      await r.ltrim(KEY[bucket], 0, MAX - 1);
      await r.lpush(KEY.events, raw);
      await r.ltrim(KEY.events, 0, MAX - 1);
      return;
    } catch (e) {
      console.error("[riwayat]", bucket, e);
    }
  }
  const m = mem();
  if (!m[bucket]) m[bucket] = [];
  m[bucket].unshift(ev);
  if (m[bucket].length > MAX) m[bucket].length = MAX;
  if (!m.events) m.events = [];
  m.events.unshift(ev);
  if (m.events.length > MAX) m.events.length = MAX;
}

function parse(s: unknown): RiwayatEvent | null {
  try {
    if (typeof s === "object" && s && (s as RiwayatEvent).id) return s as RiwayatEvent;
    if (typeof s === "string") return JSON.parse(s) as RiwayatEvent;
  } catch {
    /* ignore */
  }
  return null;
}

export async function listRiwayat(
  bucket: RiwayatBucket = "events",
  limit = 100
): Promise<RiwayatEvent[]> {
  const n = Math.min(MAX, Math.max(1, limit));
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(KEY[bucket], 0, n - 1)) as unknown[];
      return (raw || []).map(parse).filter(Boolean) as RiwayatEvent[];
    } catch {
      return [];
    }
  }
  return (mem()[bucket] || []).slice(0, n);
}

export async function logOrder(input: {
  userId: string;
  username?: string;
  action: "create" | "otp" | "refund" | "cancel";
  orderId?: string;
  activationId?: string;
  phone?: string;
  service?: string;
  price?: number;
  status?: string;
  otp?: string;
}) {
  const ev: RiwayatEvent = {
    id: rid("ord"),
    type: `order.${input.action}`,
    at: new Date().toISOString(),
    userId: input.userId,
    username: input.username,
    data: {
      orderId: input.orderId,
      activationId: input.activationId,
      phone: input.phone,
      service: input.service,
      price: input.price,
      status: input.status,
      otp: input.otp,
    },
  };
  await push("orders", ev);
  if (input.action === "otp" || input.status === "OTP_SUCCESS") {
    await push("purchases", { ...ev, id: rid("buy"), type: "purchase.success" });
  }
}

export async function logTopup(input: {
  userId: string;
  username?: string;
  action: "create" | "paid" | "manual";
  trxId?: string;
  amount?: number;
  status?: string;
  gateway?: string;
}) {
  await push("topup", {
    id: rid("top"),
    type: `topup.${input.action}`,
    at: new Date().toISOString(),
    userId: input.userId,
    username: input.username,
    data: {
      trxId: input.trxId,
      amount: input.amount,
      status: input.status,
      gateway: input.gateway || "kipay",
    },
  });
}

export async function logAuth(input: {
  userId?: string;
  username: string;
  action: "register" | "login" | "logout";
  ok: boolean;
  error?: string;
}) {
  await push("auth", {
    id: rid("auth"),
    type: `auth.${input.action}`,
    at: new Date().toISOString(),
    userId: input.userId || input.username,
    username: input.username,
    data: { ok: input.ok, error: input.error },
  });
}

export async function logLedger(input: {
  userId: string;
  username?: string;
  type: "credit" | "debit";
  amount: number;
  balanceAfter?: number;
  reason?: string;
  ref?: string;
}) {
  await push("ledger", {
    id: rid("led"),
    type: `ledger.${input.type}`,
    at: new Date().toISOString(),
    userId: input.userId,
    username: input.username,
    data: {
      amount: input.amount,
      balanceAfter: input.balanceAfter,
      reason: input.reason,
      ref: input.ref,
    },
  });
}
