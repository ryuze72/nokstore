import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const COOKIE = "nok_admin_session";
const IDLE_MS = 1000 * 60 * 60 * 4;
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

export async function createAdminSession(): Promise<string> {
  const now = Date.now();
  return new SignJWT({
    role: "admin",
    loginAt: now,
    lastSeen: now,
  } satisfies AdminSession)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("4h")
    .sign(secretKey());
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

const cookieOpts = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 4,
};

export async function setAdminCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE, token, cookieOpts);
}

/** Attach cookie on a JSON response (more reliable in Route Handlers) */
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

export { COOKIE as ADMIN_COOKIE_NAME };
