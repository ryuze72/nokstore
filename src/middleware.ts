import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "nok_admin_session";
const FALLBACK_SECRET = "nokosreceh-admin-session-secret-arga24434-x7f3k9m2-2026";

function secretKey() {
  const s = process.env.ADMIN_SESSION_SECRET || FALLBACK_SECRET;
  if (!s || s.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET missing or too short");
  }
  return new TextEncoder().encode(s.slice(0, 64));
}

async function isAdmin(req: NextRequest) {
  const token =
    req.cookies.get(COOKIE)?.value ||
    req.headers.get("x-admin-token") ||
    "";
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return payload.role === "admin";
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname === "/" || pathname === "") {
    return NextResponse.rewrite(new URL("/index.html", req.url));
  }

  if (pathname === "/admin.html") {
    return NextResponse.next();
  }

  if (pathname === "/admin" || pathname === "/admin/" || pathname.startsWith("/admin/")) {
    if (pathname === "/admin/login") {
      return NextResponse.redirect(new URL("/admin.html", req.url));
    }
    if (!pathname.startsWith("/admin/api")) {
      return NextResponse.redirect(new URL("/admin.html", req.url));
    }
  }

  if (pathname.startsWith("/api/admin")) {
    if (pathname === "/api/admin/auth/login") return NextResponse.next();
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
