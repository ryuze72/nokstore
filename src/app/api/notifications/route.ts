import { NextRequest, NextResponse } from "next/server";
import { listBroadcasts, latestBroadcast } from "@/lib/broadcasts";
import { userFromToken } from "@/lib/users";

export const runtime = "nodejs";

/**
 * Storefront polls this for admin broadcasts.
 * Hanya user terdaftar (token valid) yang boleh ambil notifikasi.
 */
export async function GET(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-auth-token") ||
      new URL(req.url).searchParams.get("token") ||
      "";

    const user = await userFromToken(token);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Login dulu untuk menerima notifikasi" },
        { status: 401 }
      );
    }

    if (user.status === "BANNED" || user.status === "SUSPENDED") {
      return NextResponse.json(
        { success: false, error: "Akun tidak aktif" },
        { status: 403 }
      );
    }

    const url = new URL(req.url);
    const since = url.searchParams.get("since") || "";
    const latest = url.searchParams.get("latest") === "1";

    if (latest) {
      const item = await latestBroadcast();
      return NextResponse.json({
        success: true,
        data: item,
        user: user.username,
      });
    }

    const list = await listBroadcasts(20);
    const filtered = since
      ? list.filter((b) => b.createdAt > since)
      : list;

    return NextResponse.json({
      success: true,
      data: filtered,
      latestId: list[0]?.id || null,
      latestAt: list[0]?.createdAt || null,
      user: user.username,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
