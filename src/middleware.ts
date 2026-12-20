import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "nok_admin_session";
const MIN_VALID_LOGIN_AT = 1766136000000;
const SECRET_BASE = "/nkr-x7f3k9m2";
const SESSION_MAX_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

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

async function ipAllowed(ip: string): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return true;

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
    if (!enabled) return true;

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
    return list.includes(ip);
  } catch {
    return true;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip = clientIp(req);

  if (pathname === "/" || pathname === "") {
    return NextResponse.rewrite(new URL("/index.html", req.url));
  }

  // Session check endpoint — allow without IP lock friction for refresh
  if (pathname === "/api/admin/session") {
    return NextResponse.next();
  }

  if (pathname === SECRET_BASE || pathname.startsWith(`${SECRET_BASE}/`)) {
    const isLogin =
      pathname === `${SECRET_BASE}/login` ||
      pathname.startsWith(`${SECRET_BASE}/login/`);

    if (!isLogin) {
      if (!(await isAdmin(req))) {
        const url = req.nextUrl.clone();
        url.pathname = `${SECRET_BASE}/login`;
        url.searchParams.set("next", pathname);
        return NextResponse.redirect(url);
      }
      if (!(await ipAllowed(ip))) {
        return new NextResponse(
          "IP tidak diizinkan mengakses admin. Hubungi pemilik toko.",
          { status: 403, headers: { "content-type": "text/plain; charset=utf-8" } }
        );
      }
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
    if (!(await ipAllowed(ip))) {
      return new NextResponse("IP tidak diizinkan.", { status: 403 });
    }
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
    if (pathname === "/api/admin/session") {
      return NextResponse.next();
    }
    if (!(await isAdmin(req))) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    if (!(await ipAllowed(ip))) {
      return NextResponse.json(
        { success: false, error: "IP tidak diizinkan" },
        { status: 403 }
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
