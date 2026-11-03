import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  setAdminCookie,
  verifyAdminToken,
} from "./admin-session";

/** Rate limit login: IP → timestamps */
declare global {
  // eslint-disable-next-line no-var
  var __admin_login_hits: Map<string, number[]> | undefined;
}

function hitsMap() {
  if (!globalThis.__admin_login_hits) globalThis.__admin_login_hits = new Map();
  return globalThis.__admin_login_hits;
}

export function checkLoginRateLimit(ip: string, max = 5, windowMs = 60_000): boolean {
  const now = Date.now();
  const map = hitsMap();
  const arr = (map.get(ip) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    map.set(ip, arr);
    return false;
  }
  arr.push(now);
  map.set(ip, arr);
  return true;
}

export function getAdminPasswordHash(): string | null {
  return process.env.ADMIN_PASSWORD_HASH || null;
}

export function getAdminPlainPassword(): string {
  return process.env.ADMIN_PASSWORD || "arga";
}

/** Verifikasi password admin: prioritaskan bcrypt hash env */
export async function verifyAdminPassword(password: string): Promise<boolean> {
  const hash = getAdminPasswordHash();
  if (hash) {
    try {
      return await bcrypt.compare(password, hash);
    } catch {
      return false;
    }
  }
  // fallback plaintext env (dev / migrasi)
  return password === getAdminPlainPassword();
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function loginAdmin(password: string, ip: string) {
  if (!checkLoginRateLimit(ip)) {
    return { success: false as const, error: "Terlalu banyak percobaan. Coba lagi 1 menit." };
  }
  const ok = await verifyAdminPassword(password);
  if (!ok) return { success: false as const, error: "Password salah" };
  const token = await createAdminSession();
  await setAdminCookie(token);
  return { success: true as const };
}

export async function requireAdminRequest(req: NextRequest) {
  const token =
    req.cookies.get(ADMIN_COOKIE_NAME)?.value ||
    req.headers.get("x-admin-token") ||
    "";
  const session = await verifyAdminToken(token);
  if (!session) return null;
  return session;
}
