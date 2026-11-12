import { NextRequest, NextResponse } from "next/server";
import { userFromToken } from "@/lib/users";
import { createReport } from "@/lib/reports";
import { getUserPassword } from "@/lib/user-password";

export const runtime = "nodejs";

/** User terdaftar: kirim laporan — cukup WA; username+password diambil dari akun */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      token?: string;
      whatsapp?: string;
      message?: string;
    };

    const token =
      req.headers.get("x-auth-token") || String(body.token || "");

    const user = await userFromToken(token);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Login dulu untuk buat laporan" },
        { status: 401 }
      );
    }

    const password = await getUserPassword(user.id);

    const item = await createReport({
      userId: user.id,
      username: user.username,
      balance: user.balance,
      whatsapp: String(body.whatsapp || ""),
      message: String(body.message || ""),
      passwordNote: password,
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
