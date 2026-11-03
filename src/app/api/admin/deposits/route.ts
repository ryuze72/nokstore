import { NextRequest, NextResponse } from "next/server";
import * as byfast from "@/lib/byfast";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";
import { col, getDb } from "@/lib/firebase";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";

export async function GET() {
  const db = getDb();
  if (db) {
    try {
      const snap = await db
        .collection(col.deposits)
        .orderBy("createdAt", "desc")
        .limit(100)
        .get();
      const data = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          trxId: x.trxId,
          userId: x.userId,
          amount: x.amount,
          payAmount: x.payAmount,
          status: x.status,
          gateway: x.gateway,
          createdAt: x.createdAt?.toDate?.()?.toISOString?.() || null,
          user: x.username ? { username: x.username } : null,
        };
      });
      return NextResponse.json({ success: true, data, source: "firebase" });
    } catch (e) {
      console.error("[deposits]", e);
    }
  }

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
        return NextResponse.json(
          { success: false, error: "userId & amount wajib" },
          { status: 400 }
        );
      }
      const r = await creditUser(userId, amount, "deposit_manual", trxId, "admin");
      if (!r.success) return NextResponse.json(r, { status: 400 });

      const db = getDb();
      if (db) {
        await db.collection(col.deposits).doc(trxId).set(
          {
            trxId,
            userId,
            amount,
            payAmount: amount,
            status: "MANUAL",
            gateway: "manual",
            note: String(body.note || "manual confirm"),
            creditedAt: FieldValue.serverTimestamp(),
            paidAt: FieldValue.serverTimestamp(),
            createdAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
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
      return NextResponse.json(await byfast.listTransactions());
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
