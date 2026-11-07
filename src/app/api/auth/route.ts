import { NextRequest, NextResponse } from "next/server";
import * as users from "@/lib/user-store";
import {
  getAdminUsername,
  loginAdmin,
  verifyAdminPassword,
} from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      username?: string;
      password?: string;
      token?: string;
    };
    const { action } = body;

    if (action === "register") {
      // jangan izinkan daftar username admin
      const name = String(body.username || "").trim().toLowerCase();
      if (name === getAdminUsername()) {
        return NextResponse.json(
          { success: false, error: "Username tidak tersedia" },
          { status: 400 }
        );
      }
      const r = await users.register(
        String(body.username || ""),
        String(body.password || "")
      );
      if (!r.success) return NextResponse.json(r, { status: 400 });
      return NextResponse.json(r);
    }

    if (action === "login") {
      const username = String(body.username || "").trim();
      const password = String(body.password || "");

      // Login admin lewat form toko yang sama (bukan halaman baru)
      if (username.toLowerCase() === getAdminUsername()) {
        const ip =
          req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          req.headers.get("x-real-ip") ||
          "unknown";
        const admin = await loginAdmin(username, password, ip);
        if (!admin.success) {
          return NextResponse.json(
            { success: false, error: admin.error || "Username atau password salah" },
            { status: 401 }
          );
        }
        return NextResponse.json({
          success: true,
          isAdmin: true,
          redirect: "/admin",
          token: admin.token || "admin",
          user: {
            id: "admin",
            username: getAdminUsername(),
            balance: 0,
            role: "admin",
            status: "ACTIVE",
          },
        });
      }

      const r = await users.login(username, password);
      if (!r.success) return NextResponse.json(r, { status: 401 });
      return NextResponse.json(r);
    }

    if (action === "logout") {
      users.logout(String(body.token || ""));
      return NextResponse.json({ success: true });
    }

    if (action === "me") {
      const token = String(body.token || req.headers.get("x-auth-token") || "");
      const user = await users.userFromToken(token);
      if (!user) {
        return NextResponse.json({ success: false, error: "Belum login" }, { status: 401 });
      }
      return NextResponse.json({ success: true, data: user });
    }

    return NextResponse.json({ success: false, error: "action invalid" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
