/**
 * User auth sessions — must live in Redis on Vercel (memory is per-instance).
 */
import { randomBytes } from "node:crypto";
import { getRedis, hasRedis } from "./redis";

const TTL = 60 * 60 * 24 * 30; // 30 hari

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

export async function createUserSession(userId: string): Promise<string> {
  const token = randomBytes(24).toString("hex");
  mem().set(token, userId);
  if (hasRedis()) {
    try {
      await getRedis()!.set(key(token), userId, { ex: TTL });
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
  const local = mem().get(token);
  if (local) return local;
  if (hasRedis()) {
    try {
      const uid = await getRedis()!.get<string>(key(token));
      if (uid) {
        mem().set(token, String(uid));
        return String(uid);
      }
    } catch (e) {
      console.error("[session.resolve redis]", e);
    }
  }
  return null;
}

export async function destroyUserSession(token?: string | null) {
  if (!token) return;
  mem().delete(token);
  if (hasRedis()) {
    try {
      await getRedis()!.del(key(token));
    } catch (e) {
      console.error("[session.destroy redis]", e);
    }
  }
}
