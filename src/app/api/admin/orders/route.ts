import { NextRequest, NextResponse } from "next/server";
import { prisma, hasDatabase } from "@/lib/db";
import * as nokos from "@/lib/nokos";
import { creditUser } from "@/lib/user-store";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status") || "";
  const q = sp.get("q") || "";
  const page = Math.max(1, Number(sp.get("page") || 1));
  const limit = Math.min(100, Math.max(10, Number(sp.get("limit") || 20)));

  if (!hasDatabase()) {
    return NextResponse.json({
      success: true,
      data: [],
      total: 0,
      page,
      note: "DATABASE_URL belum di-set — order belum tersimpan permanen",
    });
  }

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (q) {
    where.OR = [
      { phone: { contains: q } },
      { service: { contains: q } },
      { activationId: { contains: q } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: { user: { select: { username: true, id: true } } },
    }),
  ]);

  return NextResponse.json({ success: true, data: rows, total, page, limit });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "cancel") {
      const id = String(body.id || "");
      if (!hasDatabase()) {
        return NextResponse.json({ success: false, error: "DB required" }, { status: 400 });
      }
      const order = await prisma.order.findUnique({ where: { id } });
      if (!order) return NextResponse.json({ success: false, error: "Order tidak ditemukan" }, { status: 404 });

      if (order.activationId) {
        try {
          await nokos.cancelActivation(order.activationId);
        } catch {
          /* continue */
        }
      }

      if (order.status === "WAIT_CODE" && order.price > 0) {
        await creditUser(order.userId, order.price, "order_refund", order.id, "admin");
      }

      const updated = await prisma.order.update({
        where: { id },
        data: { status: "REFUNDED" },
      });

      await writeAudit({
        actor: "admin",
        action: "order.refund",
        target: id,
        before: { status: order.status },
        after: { status: "REFUNDED" },
      });

      return NextResponse.json({ success: true, data: updated });
    }

    if (action === "exportCsv") {
      if (!hasDatabase()) {
        return NextResponse.json({ success: false, error: "DB required" }, { status: 400 });
      }
      const rows = await prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 1000,
        include: { user: { select: { username: true } } },
      });
      const header = "id,username,service,phone,price,profit,status,createdAt\n";
      const lines = rows.map((r) =>
        [
          r.id,
          r.user?.username || "",
          r.service,
          r.phone || "",
          r.price,
          r.profit,
          r.status,
          r.createdAt.toISOString(),
        ].join(",")
      );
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
