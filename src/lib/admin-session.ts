import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE = "nok_admin_session";
const IDLE_MS = 1000 * 60 * 60 * 8; // 8 jam
// Bumped 2026-12-15 after XSS incident — all previous admin JWTs become invalid
const MIN_VALID_LOGIN_AT = 1765800000000;

// Fallback jika env belum di-set di Vercel
const FALLBACK_SECRET = "nokosreceh-admin-session-secret-arga24434-x7f3k9m2-2026";

function secretKey() {
  const s = process.env.ADMIN_SESSION_SECRET || FALLBACK_SECRET;
  if (!s || s.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be set and at least 32 characters");
  }
  return new TextEncoder().encode(s.slice(0, 64));
}

export type AdminSession = {
  role: "admin";
  loginAt: number;
  lastSeen: number;
};

export async function createAdminSession(): Promise<string> {
  const now = Date.now();
  const token = await new SignJWT({
    role: "admin",
    loginAt: now,
    lastSeen: now,
  } satisfies AdminSession)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secretKey());
  return token;
}

export async function verifyAdminToken(token?: string | null): Promise<AdminSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const session = payload as unknown as AdminSession;
    if (session.role !== "admin") return null;
    if ((session.loginAt || 0) < MIN_VALID_LOGIN_AT) return null;
    if (Date.now() - (session.lastSeen || session.loginAt) > IDLE_MS) return null;
    return session;
  } catch {
    return null;
  }
}

export async function setAdminCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearAdminCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getAdminSessionFromCookies(): Promise<AdminSession | null> {
  const jar = await cookies();
  return verifyAdminToken(jar.get(COOKIE)?.value);
}

export { COOKIE as ADMIN_COOKIE_NAME };
