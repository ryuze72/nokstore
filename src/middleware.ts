import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "nok_admin_session";

function secretKey() {
  const s =
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    "dev-only-change-me";
  return new TextEncoder().encode(s.padEnd(32, "0").slice(0, 64));
}

async function isAdmin(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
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

  // Homepage → static SPA (hindari blank __next_error__)
  if (pathname === "/" || pathname === "") {
    return NextResponse.rewrite(new URL("/index.html", req.url));
  }

  // Single-file admin console
  if (pathname === "/admin.html") {
    return NextResponse.next();
  }

  // Old React admin routes → single HTML
  if (pathname === "/admin" || pathname === "/admin/" || pathname.startsWith("/admin/")) {
    if (pathname === "/admin/login") {
      return NextResponse.redirect(new URL("/admin.html", req.url));
    }
    if (!pathname.startsWith("/admin/api")) {
      return NextResponse.redirect(new URL("/admin.html", req.url));
    }
  }

  // Protect /api/admin/* except login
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
