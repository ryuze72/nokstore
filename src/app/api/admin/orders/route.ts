import { NextRequest, NextResponse } from "next/server";
import * as nokos from "@/lib/nokos";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";
import { col, getDb } from "@/lib/firebase";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";

type OrderRow = {
  id: string;
  status?: string;
  phone?: string;
  service?: string;
  serviceName?: string;
  activationId?: string;
  username?: string;
  price?: number;
  userId?: string;
  createdAt?: string | null;
  user?: { username: string } | null;
  [key: string]: unknown;
};

function isNotFound(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e || "");
  return /NOT_FOUND|5 NOT_FOUND|database .* does not exist/i.test(msg);
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status") || "";
  const q = sp.get("q") || "";
  const db = getDb();

  if (!db) {
    return NextResponse.json({
      success: true,
      data: [],
      total: 0,
      note: "Order belum tersimpan permanen (Firebase DB tidak aktif). User & saldo tetap di Redis.",
    });
  }

  try {
    let snap;
    try {
      snap = await db.collection(col.orders).orderBy("createdAt", "desc").limit(200).get();
    } catch (idxErr) {
      if (isNotFound(idxErr)) {
        return NextResponse.json({
          success: true,
          data: [],
          total: 0,
          note: "Firestore project belum punya database aktif (NOT_FOUND). Order kosong — user tetap aman di Redis. Nonaktifkan env FIREBASE_* jika tidak dipakai.",
        });
      }
      console.warn("[orders] orderBy gagal, fallback:", idxErr);
      try {
        snap = await db.collection(col.orders).limit(200).get();
      } catch (e2) {
        if (isNotFound(e2)) {
          return NextResponse.json({
            success: true,
            data: [],
            total: 0,
            note: "Firestore NOT_FOUND — database tidak ada. Order kosong.",
          });
        }
        throw e2;
      }
    }

    let rows: OrderRow[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        status: x.status ? String(x.status) : undefined,
        phone: x.phone ? String(x.phone) : undefined,
        service: x.service ? String(x.service) : undefined,
        serviceName: x.serviceName ? String(x.serviceName) : undefined,
        activationId: x.activationId ? String(x.activationId) : undefined,
        username: x.username ? String(x.username) : undefined,
        price: Number(x.price || 0),
        userId: x.userId ? String(x.userId) : undefined,
        createdAt: x.createdAt?.toDate?.()?.toISOString?.() || null,
        user: x.username ? { username: String(x.username) } : null,
      };
    });

    rows.sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );

    if (status) rows = rows.filter((r) => String(r.status || "") === status);
    if (q) {
      const qq = q.toLowerCase();
      rows = rows.filter(
        (r) =>
          String(r.phone || "").includes(qq) ||
          String(r.service || "").toLowerCase().includes(qq) ||
          String(r.username || "").toLowerCase().includes(qq) ||
          String(r.activationId || "").includes(qq)
      );
    }
    return NextResponse.json({ success: true, data: rows, total: rows.length });
  } catch (e) {
    console.error("[orders]", e);
    if (isNotFound(e)) {
      return NextResponse.json({
        success: true,
        data: [],
        total: 0,
        note: "Firestore NOT_FOUND — database project tidak ditemukan. User & saldo tetap di Redis.",
      });
    }
    return NextResponse.json({
      success: true,
      data: [],
      total: 0,
      note: "Gagal baca orders: " + (e instanceof Error ? e.message : "error"),
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");
    const db = getDb();

    if (action === "cancel") {
      const id = String(body.id || "");
      if (!db) {
        return NextResponse.json({ success: false, error: "Firebase required" }, { status: 400 });
      }
      const ref = db.collection(col.orders).doc(id);
      const snap = await ref.get();
      if (!snap.exists)
        return NextResponse.json({ success: false, error: "Order tidak ditemukan" }, { status: 404 });
      const order = snap.data()!;

      if (order.activationId) {
        try {
          await nokos.cancelActivation(order.activationId);
        } catch {
          /* continue */
        }
      }

      if (order.status === "WAIT_CODE" && Number(order.price) > 0 && order.userId) {
        await creditUser(order.userId, Number(order.price), "order_refund", id, "admin");
      }

      await ref.update({
        status: "REFUNDED",
        updatedAt: FieldValue.serverTimestamp(),
      });

      await writeAudit({
        actor: "admin",
        action: "order.refund",
        target: id,
        before: { status: order.status },
        after: { status: "REFUNDED" },
      });

      return NextResponse.json({ success: true });
    }

    if (action === "exportCsv") {
      if (!db) {
        return new NextResponse("id,username,service,phone,price,status,createdAt\n", {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="orders.csv"',
          },
        });
      }
      let snap;
      try {
        snap = await db.collection(col.orders).orderBy("createdAt", "desc").limit(1000).get();
      } catch {
        try {
          snap = await db.collection(col.orders).limit(1000).get();
        } catch {
          return new NextResponse("id,username,service,phone,price,status,createdAt\n", {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": 'attachment; filename="orders.csv"',
            },
          });
        }
      }
      const header = "id,username,service,phone,price,status,createdAt\n";
      const lines = snap.docs.map((d) => {
        const r = d.data();
        return [
          d.id,
          r.username || "",
          r.service || "",
          r.phone || "",
          r.price || 0,
          r.status || "",
          r.createdAt?.toDate?.()?.toISOString?.() || "",
        ].join(",");
      });
      return new NextResponse(header + lines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="orders.csv"',
        },
      });
    }

    return NextResponse.json({ success: false, error: "action tidak dikenal" }, { status: 400 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
