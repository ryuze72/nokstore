import { NextRequest, NextResponse } from "next/server";
import { userFromToken } from "@/lib/users";
import { createReport } from "@/lib/reports";

export const runtime = "nodejs";

/** User terdaftar: kirim laporan (WA + data akun) */
export async function POST(req: NextRequest) {
  try {
    const token =
      req.headers.get("x-auth-token") ||
      (await req.json().then((b) => b.token).catch(() => "")) ||
      "";

    // body may already be consumed — re-parse carefully
  } catch {
    /* continue below with fresh parse */
  }

  try {
    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const token =
      req.headers.get("x-auth-token") ||
      String((body as { token?: string }).token || "");

    const user = await userFromToken(token);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Login dulu untuk buat laporan" },
        { status: 401 }
      );
    }

    const whatsapp = String((body as { whatsapp?: string }).whatsapp || "");
    const message = String((body as { message?: string }).message || "");
    const passwordNote = String(
      (body as { password?: string; passwordNote?: string }).password ||
        (body as { passwordNote?: string }).passwordNote ||
        ""
    );

    const item = await createReport({
      userId: user.id,
      username: user.username,
      balance: user.balance,
      whatsapp,
      message,
      passwordNote,
    });

    return NextResponse.json({
      success: true,
      data: { id: item.id, createdAt: item.createdAt },
      message: "Laporan terkirim. Admin akan menindaklanjuti.",
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Gagal kirim laporan";
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
