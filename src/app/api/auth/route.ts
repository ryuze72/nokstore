import { NextRequest, NextResponse } from "next/server";
import * as users from "@/lib/user-store";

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
      const r = await users.register(String(body.username || ""), String(body.password || ""));
      if (!r.success) return NextResponse.json(r, { status: 400 });
      return NextResponse.json(r);
    }

    if (action === "login") {
      const r = await users.login(String(body.username || ""), String(body.password || ""));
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
