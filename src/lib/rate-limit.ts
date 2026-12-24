/**
 * Distributed rate limiter backed by Upstash Redis (falls back to in-memory Map when Redis is not configured).
 */
import { getRedis, hasRedis } from "./redis";

declare global {
  // eslint-disable-next-line no-var
  var __nok_rl_mem: Map<string, { count: number; resetAt: number }> | undefined;
}

function memStore() {
  if (!globalThis.__nok_rl_mem) globalThis.__nok_rl_mem = new Map();
  return globalThis.__nok_rl_mem;
}

export async function checkRateLimit(
  bucket: string,
  max: number,
  windowSec: number
): Promise<{ allowed: boolean; remaining: number; resetSec: number }> {
  const key = `rl:${bucket}`;
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const count = Number(await r.incr(key));
      if (count === 1) {
        await r.expire(key, windowSec);
      }
      const allowed = count <= max;
      return {
        allowed,
        remaining: Math.max(0, max - count),
        resetSec: windowSec,
      };
    } catch (e) {
      console.error("[rate-limit redis]", e);
    }
  }

  const now = Date.now();
  const store = memStore();
  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return { allowed: true, remaining: Math.max(0, max - 1), resetSec: windowSec };
  }
  entry.count += 1;
  store.set(key, entry);
  const resetSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  return {
    allowed: entry.count <= max,
    remaining: Math.max(0, max - entry.count),
    resetSec,
  };
}
