/**
 * Admin → user broadcast notifications
 * Stored in Redis (preferred) or process memory.
 * Storefront polls GET /api/notifications and shows browser Notification when enabled.
 */
import { getRedis, hasRedis } from "./redis";

export type Broadcast = {
  id: string;
  title: string;
  body: string;
  /** ISO timestamp */
  createdAt: string;
  /** admin username / actor */
  by: string;
};

const KEY = "broadcasts:list";
const MAX = 50;

declare global {
  // eslint-disable-next-line no-var
  var __nok_broadcasts: Broadcast[] | undefined;
}

function mem(): Broadcast[] {
  if (!globalThis.__nok_broadcasts) globalThis.__nok_broadcasts = [];
  return globalThis.__nok_broadcasts;
}

function id() {
  return `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function listBroadcasts(limit = 30): Promise<Broadcast[]> {
  const n = Math.min(MAX, Math.max(1, limit));
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(KEY, 0, n - 1)) as string[];
      return (raw || [])
        .map((s) => {
          try {
            return JSON.parse(typeof s === "string" ? s : String(s)) as Broadcast;
          } catch {
            return null;
          }
        })
        .filter(Boolean) as Broadcast[];
    } catch (e) {
      console.error("[broadcasts.list redis]", e);
    }
  }
  return mem().slice(0, n);
}

export async function latestBroadcast(): Promise<Broadcast | null> {
  const list = await listBroadcasts(1);
  return list[0] || null;
}

export async function createBroadcast(input: {
  title: string;
  body: string;
  by?: string;
}): Promise<Broadcast> {
  const title = String(input.title || "").trim().slice(0, 80);
  const body = String(input.body || "").trim().slice(0, 280);
  if (!title) throw new Error("Judul wajib diisi");
  if (!body) throw new Error("Isi notifikasi wajib diisi");

  const item: Broadcast = {
    id: id(),
    title,
    body,
    createdAt: new Date().toISOString(),
    by: String(input.by || "admin").slice(0, 40),
  };

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.lpush(KEY, JSON.stringify(item));
      await r.ltrim(KEY, 0, MAX - 1);
      return item;
    } catch (e) {
      console.error("[broadcasts.create redis]", e);
      // fall through to memory
    }
  }

  const arr = mem();
  arr.unshift(item);
  if (arr.length > MAX) arr.length = MAX;
  return item;
}
