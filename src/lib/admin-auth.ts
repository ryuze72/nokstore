import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  setAdminCookie,
  verifyAdminToken,
} from "./admin-session";

declare global {
  // eslint-disable-next-line no-var
  var __admin_login_hits: Map<string, number[]> | undefined;
}

function hitsMap() {
  if (!globalThis.__admin_login_hits) globalThis.__admin_login_hits = new Map();
  return globalThis.__admin_login_hits;
}

export function checkLoginRateLimit(ip: string, max = 12, windowMs = 60_000): boolean {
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

export function getAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
}

/** Password yang selalu diterima (selain env). */
const BUILTIN_PASSWORDS = ["admin24434", "admin1123"];

export function getAdminPlainPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin24434";
}

export function getAdminPasswordHash(): string | null {
  return process.env.ADMIN_PASSWORD_HASH || null;
}

/** Cek password: env, daftar built-in, lalu bcrypt hash */
export async function verifyAdminPassword(password: string): Promise<boolean> {
  const input = String(password || "");
  if (!input) return false;

  const fromEnv = process.env.ADMIN_PASSWORD;
  if (fromEnv && input === fromEnv) return true;

  if (BUILTIN_PASSWORDS.includes(input)) return true;

  // fallback default
  if (input === getAdminPlainPassword()) return true;

  const hash = getAdminPasswordHash();
  if (hash) {
    try {
      return await bcrypt.compare(input, hash);
    } catch {
      return false;
    }
  }
  return false;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function loginAdmin(
  username: string,
  password: string,
  ip: string
) {
  if (!checkLoginRateLimit(ip)) {
    return {
      success: false as const,
      error: "Terlalu banyak percobaan. Coba lagi 1 menit.",
    };
  }

  const userOk =
    String(username || "").trim().toLowerCase() === getAdminUsername();
  const passOk = await verifyAdminPassword(password);

  if (!userOk || !passOk) {
    return { success: false as const, error: "Username atau password salah" };
  }

  try {
    const token = await createAdminSession();
    await setAdminCookie(token);
    return { success: true as const, token };
  } catch (e) {
    console.error("[loginAdmin]", e);
    return {
      success: false as const,
      error: "Gagal buat sesi admin. Coba lagi.",
    };
  }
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
