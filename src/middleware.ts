import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "nok_admin_session";
const MIN_VALID_LOGIN_AT = 1766136000000;
const SECRET_BASE = "/nkr-x7f3k9m2";

function secretKey() {
  const s = process.env.ADMIN_SESSION_SECRET;
  if (!s || s.length < 32) return null;
  return new TextEncoder().encode(s.slice(0, 64));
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
    return true;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname === "/" || pathname === "") {
    return NextResponse.rewrite(new URL("/index.html", req.url));
  }

  // Block public /admin (redirects also in next.config)
  if (
    pathname === "/admin" ||
    pathname === "/admin/" ||
    (pathname.startsWith("/admin/") && !pathname.startsWith("/admin/login"))
  ) {
    // Internal rewrite destination is /admin — only protect when request URL is public /admin
    // Actual secret traffic is rewritten FROM /nkr-x7f3k9m2 → /admin, so check x-middleware-rewrite or original path via header
  }

  // Secret admin UI paths
  if (pathname === SECRET_BASE || pathname.startsWith(`${SECRET_BASE}/`)) {
    const isLogin =
      pathname === `${SECRET_BASE}/login` || pathname.startsWith(`${SECRET_BASE}/login/`);
    if (!isLogin) {
      if (!(await isAdmin(req))) {
        const url = req.nextUrl.clone();
        url.pathname = `${SECRET_BASE}/login`;
        url.searchParams.set("next", pathname);
        return NextResponse.redirect(url);
      }
    }
  }

  // API admin — require session (except nothing; login disabled)
  if (pathname.startsWith("/api/admin")) {
    if (
      pathname === "/api/admin/auth/login" ||
      pathname.startsWith("/api/admin/auth/login")
    ) {
      return NextResponse.json(
        { success: false, error: "Password login disabled. Use OTP." },
        { status: 403 }
      );
    }
    // logout allowed with or without session
    if (pathname.startsWith("/api/admin/auth/logout")) {
      return NextResponse.next();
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
    "/admin",
    "/admin/:path*",
    "/nkr-x7f3k9m2",
    "/nkr-x7f3k9m2/:path*",
    "/api/admin/:path*",
  ],
};
