import { NextRequest, NextResponse } from "next/server";
import { resolveUserIdFromToken } from "@/lib/session";
import { listDepositsByUser } from "@/lib/deposit-log";

export const runtime = "nodejs";

/**
 * Riwayat top up milik user yang sedang login.
 * GET /api/deposits
 * Header: x-auth-token
 */
export async function GET(req: NextRequest) {
  const token = req.headers.get("x-auth-token") || "";
  const userId = await resolveUserIdFromToken(token);
  if (!userId) {
    return NextResponse.json({ success: false, error: "Belum login" }, { status: 401 });
  }

  try {
    const rows = await listDepositsByUser(userId, 40);
    const data = rows.map((x) => ({
      id: x.trxId || x.id,
      trxId: x.trxId,
      amount: x.amount,
      payAmount: x.payAmount ?? x.amount,
      status: x.status,
      gateway: x.gateway,
      createdAt: x.createdAt,
      paidAt: x.paidAt || null,
      expiresAt: x.expiresAt || null,
      qrImage: `/api/qris-image?trx=${encodeURIComponent(x.trxId)}`,
    }));
    return NextResponse.json({ success: true, data, total: data.length });
  } catch (e) {
    console.error("[user.deposits]", e);
    return NextResponse.json({ success: false, error: "Gagal memuat riwayat" }, { status: 500 });
  }
}
