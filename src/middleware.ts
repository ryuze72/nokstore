import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "nok_admin_session";
// Must match src/lib/admin-session.ts MIN_VALID_LOGIN_AT
const MIN_VALID_LOGIN_AT = 1798080000000;
const SECRET_BASE = "/nkr-x7f3k9m2";
const SESSION_MAX_MS = 1000 * 60 * 60 * 24 * 14;

function secretKey() {
  const s = process.env.ADMIN_SESSION_SECRET;
  if (!s || s.length < 32) return null;
  return new TextEncoder().encode(s.slice(0, 64));
}

function clientIp(req: NextRequest): string {
  const xf = req.headers.get("x-forwarded-for") || "";
  const first = xf.split(",")[0]?.trim();
  if (first) return first.replace(/^::ffff:/, "");
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    "unknown"
  ).replace(/^::ffff:/, "");
}

async function isAdmin(req: NextRequest) {
  const key = secretKey();
  if (!key) return false;
  const token =
    req.cookies.get(COOKIE)?.value ||
    req.headers.get("x-admin-token") ||
    "";
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, key);
    if (payload.role !== "admin") return false;
    if (Number(payload.loginAt || 0) < MIN_VALID_LOGIN_AT) return false;
    if (Date.now() - Number(payload.loginAt || 0) > SESSION_MAX_MS) return false;
    return true;
  } catch {
    return false;
  }
}

async function checkIpLock(ip: string): Promise<boolean | null> {
  // Emergency: set ADMIN_IP_LOCK_OFF=1 di Vercel untuk matikan IP lock total
  if (process.env.ADMIN_IP_LOCK_OFF === "1" || process.env.ADMIN_IP_LOCK_OFF === "true") {
    return null;
  }
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const enabledRes = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["GET", "admin:ip:enabled"]),
    });
    const enabledJson = (await enabledRes.json()) as { result?: unknown };
    const enabled =
      String(enabledJson.result) === "1" || String(enabledJson.result) === "true";
    if (!enabled) return null;

    const membersRes = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SMEMBERS", "admin:ip:allow"]),
    });
    const membersJson = (await membersRes.json()) as { result?: unknown };
    const list = Array.isArray(membersJson.result)
      ? membersJson.result.map((x) => String(x))
      : [];
    if (list.length === 0) return false;
    const n = ip.replace(/^::ffff:/, "");
    return list.includes(n) || list.includes(ip);
  } catch {
    return null;
  }
}

function forbiddenIp() {
  return new NextResponse(
    "Akses ditolak. IP ini tidak terdaftar untuk admin.",
    {
      status: 403,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      },
    }
  );
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip = clientIp(req);

  if (pathname === "/" || pathname === "") {
    return NextResponse.rewrite(new URL("/index.html", req.url));
  }

  if (pathname === "/api/admin/session") {
    const lock = await checkIpLock(ip);
    if (lock === false) {
      return NextResponse.json(
        { success: false, error: "IP tidak diizinkan" },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  // Halaman login SELALU bisa dibuka (IP lock tidak blok login).
  // IP lock hanya untuk console + API setelah login — IP auto-daftar saat OTP sukses.
  if (pathname === SECRET_BASE || pathname.startsWith(`${SECRET_BASE}/`)) {
    const isLogin =
      pathname === `${SECRET_BASE}/login` ||
      pathname.startsWith(`${SECRET_BASE}/login/`);

    if (isLogin) {
      return NextResponse.next();
    }

    const lock = await checkIpLock(ip);
    if (lock === false) {
      return forbiddenIp();
    }

    if (!(await isAdmin(req))) {
      const url = req.nextUrl.clone();
      url.pathname = `${SECRET_BASE}/login`;
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }

  if (
    pathname === "/x7f3k9m2-console.html" ||
    pathname === "/nkr-k9m2x7q1p4a8f3.html"
  ) {
    if (!(await isAdmin(req))) {
      const url = req.nextUrl.clone();
      url.pathname = `${SECRET_BASE}/login`;
      return NextResponse.redirect(url);
    }
    const lock = await checkIpLock(ip);
    if (lock === false) return forbiddenIp();
  }

  if (pathname.startsWith("/api/admin")) {
    if (pathname.startsWith("/api/admin/auth/login")) {
      return NextResponse.json(
        { success: false, error: "Password login disabled. Use OTP." },
        { status: 403 }
      );
    }
    if (pathname.startsWith("/api/admin/auth/logout")) {
      return NextResponse.next();
    }

    const lock = await checkIpLock(ip);
    if (lock === false) {
      return NextResponse.json(
        { success: false, error: "IP tidak diizinkan" },
        { status: 403 }
      );
    }

    if (!(await isAdmin(req))) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/nkr-x7f3k9m2",
    "/nkr-x7f3k9m2/:path*",
    "/x7f3k9m2-console.html",
    "/nkr-k9m2x7q1p4a8f3.html",
    "/api/admin/:path*",
  ],
};
