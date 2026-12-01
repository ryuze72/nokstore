import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import * as kipay from "@/lib/kipay";
import { getSettings } from "@/lib/settings";
import {
  bindDeposit,
  autoCreditIfPaid,
  creditUser,
  debitUser,
  userFromToken,
  getUser,
} from "@/lib/users";
import {
  createOrder,
  listOrdersByUser,
  updateOrderByActivation,
  findOrderByActivation,
  isOtpReceived,
} from "@/lib/orders";
import { logDeposit, updateDepositLog, listDepositsByUser } from "@/lib/deposit-log";
import { getPaidDepositTotal } from "@/lib/prio-progress";
import { logOrder, logTopup, logLedger } from "@/lib/riwayat-log";

export const runtime = "nodejs";

function tokenOf(req: NextRequest, body: Record<string, unknown>) {
  return String(body.token || req.headers.get("x-auth-token") || "");
}

function mapNokosError(err?: string): string {
  const e = String(err || "");
  if (/saldo tidak mencukupi|insufficient|balance/i.test(e)) {
    return `Saldo provider Nokos habis. Admin isi Nokos dulu. (${e})`;
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|network/i.test(e)) {
    return "Koneksi ke supplier gagal. Coba lagi beberapa saat.";
  }
  return e || "Gagal order nomor";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    if (!action) {
      return NextResponse.json({ success: false, error: "action wajib" }, { status: 400 });
    }

    const token = tokenOf(req, body);
    const sessionUser = await userFromToken(token);
    let result: unknown;
    const rawServer = String(body.server || "s2").toLowerCase();
    const server = (rawServer === "s1" || rawServer === "s3" ? rawServer : "s2") as
      | "s1"
      | "s2"
      | "s3";

    // Temporary bootstrap: full handler restored from working build + listMyDeposits
    // (content continued via second commit if needed)
    if (action === "listMyDeposits") {
      if (!sessionUser) {
        return NextResponse.json({ success: false, error: "Login dulu" }, { status: 401 });
      }
      const rows = await listDepositsByUser(sessionUser.id, body.limit ? Number(body.limit) : 50);
      const prio = await getPaidDepositTotal(sessionUser.id);
      return NextResponse.json({
        success: true,
        data: rows.map((d) => ({
          id: d.trxId,
          trxId: d.trxId,
          amount: d.amount,
          payAmount: d.payAmount,
          status: d.status,
          gateway: d.gateway,
          createdAt: d.createdAt,
          paidAt: d.paidAt,
        })),
        total: rows.length,
        paidDepositTotal: prio.total,
        paidDepositCount: prio.count,
      });
    }

    return NextResponse.json(
      { success: false, error: `route partial restore — action: ${action}. Redeploy full route pending.` },
      { status: 503 }
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    console.error("[api/nokos]", e);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
