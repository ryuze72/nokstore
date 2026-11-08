import { NextRequest, NextResponse } from "next/server";
import * as byfast from "@/lib/byfast";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";
import { col, getDb } from "@/lib/firebase";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";

export async function GET() {
  const warnings: string[] = [];
  let data: Record<string, unknown>[] = [];
  let source = "none";

  const db = getDb();
  if (db) {
    try {
      // Coba dengan orderBy; jika index belum ada, fallback tanpa order
      let snap;
      try {
        snap = await db
          .collection(col.deposits)
          .orderBy("createdAt", "desc")
          .limit(100)
          .get();
      } catch {
        snap = await db.collection(col.deposits).limit(100).get();
        warnings.push("Firestore deposits: orderBy gagal (index?), pakai limit saja");
      }
      data = snap.docs.map((d) => {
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
      // sort manual jika tanpa orderBy
      data.sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      );
      source = "firebase";
    } catch (e) {
      console.error("[deposits firebase]", e);
      warnings.push(
        "Firebase deposits gagal: " + (e instanceof Error ? e.message : "error")
      );
    }
  } else {
    warnings.push("Firebase belum aktif — deposit lokal kosong");
  }

  // Fallback / tambahan dari ByFast (jangan gagalkan response)
  try {
    const list = await byfast.listTransactions();
    if (list.success && Array.isArray(list.data) && list.data.length) {
      if (source === "none") {
        data = list.data.map((t) => ({
          id: t.trx_id,
          trxId: t.trx_id,
          amount: t.amount,
          payAmount: t.pay_amount || t.amount,
          status: ["success", "paid", "settlement"].includes(t.status)
            ? "PAID"
            : t.status === "expired"
              ? "EXPIRED"
              : "PENDING",
          gateway: "byfast",
          createdAt: t.created_at || t.paid_at || null,
          user: null,
        }));
        source = "byfast";
      }
    } else if (!list.success) {
      warnings.push("ByFast: " + (list.error || "gagal ambil transaksi"));
    }
  } catch (e) {
    warnings.push(
      "ByFast network: " + (e instanceof Error ? e.message : "fetch failed")
    );
  }

  return NextResponse.json({
    success: true,
    data,
    source,
    warning: warnings.length ? warnings.join(" · ") : undefined,
  });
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
        try {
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
        } catch (e) {
          console.error("[deposit manual firestore]", e);
        }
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
      // selalu 200 agar UI tidak crash
      return NextResponse.json({
        success: true,
        data: list.data || [],
        warning: list.success ? undefined : list.error,
      });
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
