import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  refreshAdminSession,
  verifyAdminToken,
  withAdminCookie,
  clearAdminCookie,
} from "@/lib/admin-session";

export const runtime = "nodejs";

/** GET — check session + sliding refresh cookie */
export async function GET(req: NextRequest) {
  const token =
    req.cookies.get(ADMIN_COOKIE_NAME)?.value ||
    req.headers.get("x-admin-token") ||
    "";
  const session = await verifyAdminToken(token);
  if (!session) {
    return NextResponse.json({ success: false, authenticated: false }, { status: 401 });
  }

  const fresh = await refreshAdminSession(token);
  const res = NextResponse.json({
    success: true,
    authenticated: true,
    data: {
      role: session.role,
      loginAt: session.loginAt,
      lastSeen: Date.now(),
    },
  });
  if (fresh) return withAdminCookie(res, fresh);
  return res;
}

/** POST logout */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === "logout" || !body.action) {
    const res = NextResponse.json({ success: true });
    res.cookies.set(ADMIN_COOKIE_NAME, "", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    try {
      await clearAdminCookie();
    } catch {
      /* ignore */
    }
    return res;
  }
  return NextResponse.json({ success: false, error: "invalid" }, { status: 400 });
}
