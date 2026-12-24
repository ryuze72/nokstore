/**
 * User auth sessions — must live in Redis on Vercel (memory is per-instance).
 * SESSION_EPOCH: bump this (or set Redis key session:epoch) to invalidate ALL existing user tokens.
 */
import { randomBytes } from "node:crypto";
import { getRedis, hasRedis } from "./redis";

const TTL = 60 * 60 * 24 * 30; // 30 hari
// Bumped 2026-12-15 after XSS incident — all previous user sessions become invalid
const SESSION_EPOCH = 1765800000000;

declare global {
  // eslint-disable-next-line no-var
  var __nok_sessions: Map<string, string> | undefined;
}

function mem() {
  if (!globalThis.__nok_sessions) globalThis.__nok_sessions = new Map();
  return globalThis.__nok_sessions;
}

function key(token: string) {
  return `session:${token}`;
}

function metaKey(token: string) {
  return `sessionmeta:${token}`;
}

export async function createUserSession(userId: string): Promise<string> {
  const token = randomBytes(24).toString("hex");
  mem().set(token, userId);
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.set(key(token), userId, { ex: TTL });
      await r.set(metaKey(token), String(SESSION_EPOCH), { ex: TTL });
    } catch (e) {
      console.error("[session.create redis]", e);
    }
  }
  return token;
}

export async function resolveUserIdFromToken(
  token?: string | null
): Promise<string | null> {
  if (!token) return null;
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const uid = await r.get<string>(key(token));
      if (!uid) {
        mem().delete(token);
        return null;
      }
      // Reject sessions created before the current epoch (force logout all)
      const meta = await r.get<string>(metaKey(token));
      const createdEpoch = Number(meta || 0);
      if (createdEpoch < SESSION_EPOCH) {
        await r.del(key(token));
        await r.del(metaKey(token));
        mem().delete(token);
        return null;
      }
      return String(uid);
    } catch (e) {
      console.error("[session.resolve redis]", e);
      return null;
    }
  }
  return mem().get(token) || null;
}

export async function destroyUserSession(token?: string | null) {
  if (!token) return;
  mem().delete(token);
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.del(key(token));
      await r.del(metaKey(token));
    } catch (e) {
      console.error("[session.destroy redis]", e);
    }
  }
}
