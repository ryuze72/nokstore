import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "nok_admin_session";
const MIN_VALID_LOGIN_AT = 1766136000000;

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

  // Block obvious admin paths — force use of obfuscated path only
  if (
    pathname === "/admin" ||
    pathname === "/admin/" ||
    pathname.startsWith("/admin/") ||
    pathname === "/admin.html"
  ) {
    return NextResponse.redirect(new URL("/", req.url));
  }

  if (pathname.startsWith("/api/admin")) {
    if (pathname === "/api/admin/auth/login") {
      return NextResponse.json(
        { success: false, error: "Disabled" },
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
    "/admin",
    "/admin/:path*",
    "/admin.html",
    "/api/admin/:path*",
  ],
};
