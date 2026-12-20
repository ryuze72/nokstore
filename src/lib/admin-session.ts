import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const COOKIE = "nok_admin_session";
// Persist across browser reload / tab close. Re-login only after long idle or logout.
const SESSION_DAYS = 14;
const SESSION_SEC = 60 * 60 * 24 * SESSION_DAYS;
const IDLE_MS = 1000 * SESSION_SEC;
// Invalidate sessions issued before this security lockdown
const MIN_VALID_LOGIN_AT = 1766136000000;

function secretKey() {
  const s = process.env.ADMIN_SESSION_SECRET;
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

export async function createAdminSession(prev?: AdminSession | null): Promise<string> {
  const now = Date.now();
  const loginAt = prev?.loginAt && prev.loginAt >= MIN_VALID_LOGIN_AT ? prev.loginAt : now;
  return new SignJWT({
    role: "admin",
    loginAt,
    lastSeen: now,
  } satisfies AdminSession)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function verifyAdminToken(token?: string | null): Promise<AdminSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const session = payload as unknown as AdminSession;
    if (session.role !== "admin") return null;
    if ((session.loginAt || 0) < MIN_VALID_LOGIN_AT) return null;
    // Hard max age from loginAt (not lastSeen alone — lastSeen is refreshed)
    if (Date.now() - (session.loginAt || 0) > IDLE_MS) return null;
    return session;
  } catch {
    return null;
  }
}

const cookieOpts = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_SEC,
};

export async function setAdminCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE, token, cookieOpts);
}

export function withAdminCookie(res: NextResponse, token: string) {
  res.cookies.set(COOKIE, token, cookieOpts);
  return res;
}

export async function clearAdminCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", { ...cookieOpts, maxAge: 0 });
}

export async function getAdminSessionFromCookies(): Promise<AdminSession | null> {
  const jar = await cookies();
  return verifyAdminToken(jar.get(COOKIE)?.value);
}

/** Issue a refreshed token (extends cookie lifetime while browsing) */
export async function refreshAdminSession(token?: string | null): Promise<string | null> {
  const session = await verifyAdminToken(token);
  if (!session) return null;
  return createAdminSession(session);
}

export { COOKIE as ADMIN_COOKIE_NAME, SESSION_SEC as ADMIN_SESSION_MAX_AGE };
