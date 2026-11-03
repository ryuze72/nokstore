import { NextRequest, NextResponse } from "next/server";
import { prisma, hasDatabase } from "@/lib/db";
import * as byfast from "@/lib/byfast";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const status = req.nextUrl.searchParams.get("status") || "";

  if (hasDatabase()) {
    const where = status ? { status: status as "PENDING" | "PAID" | "EXPIRED" | "FAILED" | "MANUAL" } : {};
    const rows = await prisma.deposit.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { username: true, id: true } } },
    });
    return NextResponse.json({ success: true, data: rows, source: "db" });
  }

  // Fallback: list from ByFast gateway
  const list = await byfast.listTransactions();
  if (!list.success) return NextResponse.json(list);
  const data = (list.data || []).map((t) => ({
    id: t.trx_id || t.id,
    trxId: t.trx_id || t.id,
    amount: t.amount,
    payAmount: t.pay_amount || t.amount,
    status: ["success", "paid", "settlement"].includes(t.status)
      ? "PAID"
      : t.status === "expired"
        ? "EXPIRED"
        : "PENDING",
    gateway: "byfast",
    createdAt: t.created_at || null,
    user: null,
  }));
  return NextResponse.json({ success: true, data, source: "byfast" });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "manualConfirm") {
      const userId = String(body.userId || "");
      const amount = Number(body.amount || 0);
      const trxId = String(body.trxId || `manual-${Date.now()}`);
      if (!userId || amount <= 0) {
        return NextResponse.json({ success: false, error: "userId & amount wajib" }, { status: 400 });
      }
      const r = await creditUser(userId, amount, "deposit_manual", trxId, "admin");
      if (!r.success) return NextResponse.json(r, { status: 400 });

      if (hasDatabase()) {
        await prisma.deposit.upsert({
          where: { trxId },
          create: {
            trxId,
            userId,
            amount,
            payAmount: amount,
            status: "MANUAL",
            gateway: "manual",
            creditedAt: new Date(),
            paidAt: new Date(),
            note: String(body.note || "manual confirm"),
          },
          update: {
            status: "MANUAL",
            creditedAt: new Date(),
            userId,
          },
        });
      }

      await writeAudit({
        actor: "admin",
        action: "deposit.manual_confirm",
        target: userId,
        after: { amount, trxId, balance: r.balance },
      });

      return NextResponse.json({ success: true, data: { balance: r.balance } });
    }

    if (action === "syncByfast") {
      const list = await byfast.listTransactions();
      return NextResponse.json(list);
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
