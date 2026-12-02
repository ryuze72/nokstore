import { NextRequest, NextResponse } from "next/server";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";
import { listDeposits, logDeposit, updateDepositLog } from "@/lib/deposit-log";
import { requireAdminRequest } from "@/lib/admin-auth";
import * as kipay from "@/lib/kipay";
import { autoCreditIfPaid } from "@/lib/users";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Ambil lebih banyak — jangan terasa "reset" karena limit kecil
    const rows = await listDeposits(500);
    // Reconcile: cek KiPay untuk deposit PENDING yang mungkin sudah lunas
    for (const x of rows) {
      const st = String(x.status || "").toUpperCase();
      if (st !== "PENDING" && st !== "WAIT" && st !== "GAGAL_BAYAR") continue;
      if (String(x.gateway || "").toLowerCase() !== "kipay") continue;
      try {
        const live = await kipay.getTransaction(x.trxId);
        if (live.success && live.data && live.data.status === "paid") {
          await autoCreditIfPaid(x.trxId, Number(x.amount || 0));
          await updateDepositLog(x.trxId, {
            status: "PAID",
            paidAt: new Date().toISOString(),
            payAmount: live.data.amount,
            userId: x.userId,
            amount: x.amount,
            gateway: "kipay",
          });
          x.status = "PAID";
          x.paidAt = new Date().toISOString();
        }
      } catch {
        /* skip one */
      }
    }
    const seen = new Set<string>();
    const unique = rows.filter((x) => {
      if (seen.has(x.trxId)) return false;
      seen.add(x.trxId);
      return true;
    });
    const data = unique.map((x) => ({
      id: x.id || x.trxId,
      trxId: x.trxId,
      userId: x.userId,
      amount: x.amount,
      payAmount: x.payAmount ?? x.amount,
      status: x.status,
      gateway: x.gateway,
      createdAt: x.createdAt,
      paidAt: x.paidAt || null,
      user: x.username ? { username: x.username } : null,
      username: x.username || null,
    }));
    const paid = data.filter((x) => /PAID|SUCCESS|MANUAL/i.test(String(x.status || "")));
    const pending = data.filter((x) => /PENDING|WAIT/i.test(String(x.status || "")));
    const kipayPaid = paid.filter((x) => String(x.gateway || "").toLowerCase() === "kipay");
    const totalPaidAmount = paid.reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalKipayPaid = kipayPaid.reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalPendingAmount = pending.reduce((s, x) => s + Number(x.amount || 0), 0);

    return NextResponse.json({
      success: true,
      data,
      total: data.length,
      source: "redis",
      totals: {
        all: data.length,
        paid: paid.length,
        pending: pending.length,
        totalPaidAmount,
        totalKipayPaid,
        totalPendingAmount,
        note: "Total lunas dari log permanen + cek ulang KiPay. Deposit lunas tidak dihapus.",
      },
    });
  } catch (e) {
    console.error("[admin.deposits]", e);
    return NextResponse.json({
      success: true,
      data: [],
      total: 0,
      warning: e instanceof Error ? e.message : "gagal baca deposit",
      source: "error",
    });
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "manualConfirm") {
      const userId = String(body.userId || "");
      const amount = Number(body.amount || 0);
      const trxId = String(body.trxId || `manual-${Date.now()}`);
      const username = body.username ? String(body.username) : undefined;
      if (!userId || amount <= 0) {
        return NextResponse.json(
          { success: false, error: "userId & amount wajib" },
          { status: 400 }
        );
      }
      const r = await creditUser(userId, amount, "deposit_manual", trxId, "admin");
      if (!r.success) return NextResponse.json(r, { status: 400 });

      await logDeposit({
        trxId,
        userId,
        username,
        amount,
        payAmount: amount,
        status: "MANUAL",
        gateway: "manual",
      });
      await updateDepositLog(trxId, {
        status: "MANUAL",
        paidAt: new Date().toISOString(),
      });

      await writeAudit({
        actor: "admin",
        action: "deposit.manual_confirm",
        target: userId,
        after: { amount, trxId, balance: r.balance },
      });

      return NextResponse.json({ success: true, data: { balance: r.balance } });
    }

    if (action === "syncKipay") {
      const trxId = String(body.trxId || "");
      if (!trxId) {
        return NextResponse.json({ success: false, error: "trxId wajib" }, { status: 400 });
      }
      const live = await kipay.getTransaction(trxId);
      if (!live.success || !live.data) {
        return NextResponse.json(
          { success: false, error: live.error || "KiPay tidak menemukan transaksi" },
          { status: 404 }
        );
      }
      if (live.data.status === "paid") {
        const auto = await autoCreditIfPaid(trxId, Number(live.data.requested_amount || live.data.amount || 0));
        await updateDepositLog(trxId, {
          status: "PAID",
          paidAt: new Date().toISOString(),
          payAmount: live.data.amount,
          amount: Number(live.data.requested_amount || live.data.amount || 0),
          gateway: "kipay",
          userId: auto.userId,
        });
        return NextResponse.json({
          success: true,
          data: { kipay: live.data, credited: auto.credited, already: auto.already },
        });
      }
      return NextResponse.json({
        success: true,
        data: { kipay: live.data, credited: 0 },
      });
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
