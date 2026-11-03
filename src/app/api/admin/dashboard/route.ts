import { NextResponse } from "next/server";
import { prisma, hasDatabase } from "@/lib/db";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";
import { listUsers } from "@/lib/user-store";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export async function GET() {
  try {
    const settings = getSettings();
    const users = await listUsers();
    const nok = await nokos.getBalance();
    const nokosBalance = nok.success ? Number(nok.data?.balance ?? 0) : null;

    let byfastBalance: number | null = null;
    try {
      const txs = await byfast.listTransactions();
      if (txs.success && Array.isArray(txs.data)) {
        // approximate: sum paid amounts (display only)
        byfastBalance = txs.data
          .filter((t) => ["success", "paid", "settlement"].includes(t.status))
          .reduce((s, t) => s + Number(t.amount || 0), 0);
      }
    } catch {
      /* ignore */
    }

    const now = new Date();
    const day0 = startOfDay(now);
    const day7 = new Date(day0.getTime() - 7 * 86400000);
    const day30 = new Date(day0.getTime() - 30 * 86400000);

    let stats = {
      ordersToday: 0,
      orders7: 0,
      orders30: 0,
      revenueToday: 0,
      revenue7: 0,
      revenue30: 0,
      profitToday: 0,
      profit7: 0,
      profit30: 0,
      depositsToday: 0,
      depositsPaidToday: 0,
      usersToday: 0,
      users7: 0,
      usersTotal: users.length,
      topServices: [] as { service: string; count: number }[],
      chart: [] as { date: string; orders: number; revenue: number }[],
    };

    if (hasDatabase()) {
      const orders = await prisma.order.findMany({
        where: { createdAt: { gte: day30 } },
        select: {
          createdAt: true,
          price: true,
          profit: true,
          service: true,
          status: true,
        },
      });
      const deposits = await prisma.deposit.findMany({
        where: { createdAt: { gte: day0 } },
      });

      const byDay = new Map<string, { orders: number; revenue: number }>();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(day0.getTime() - i * 86400000);
        byDay.set(d.toISOString().slice(0, 10), { orders: 0, revenue: 0 });
      }

      const svcCount = new Map<string, number>();

      for (const o of orders) {
        const t = o.createdAt.getTime();
        if (t >= day0.getTime()) {
          stats.ordersToday++;
          stats.revenueToday += o.price;
          stats.profitToday += o.profit;
        }
        if (t >= day7.getTime()) {
          stats.orders7++;
          stats.revenue7 += o.price;
          stats.profit7 += o.profit;
        }
        stats.orders30++;
        stats.revenue30 += o.price;
        stats.profit30 += o.profit;

        const key = o.createdAt.toISOString().slice(0, 10);
        const bucket = byDay.get(key);
        if (bucket) {
          bucket.orders++;
          bucket.revenue += o.price;
        }
        svcCount.set(o.service, (svcCount.get(o.service) || 0) + 1);
      }

      stats.depositsToday = deposits.length;
      stats.depositsPaidToday = deposits.filter((d) => d.status === "PAID" || d.status === "MANUAL").length;
      stats.chart = [...byDay.entries()].map(([date, v]) => ({ date, ...v }));
      stats.topServices = [...svcCount.entries()]
        .map(([service, count]) => ({ service, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      stats.usersToday = users.filter(
        (u) => u.createdAt && new Date(u.createdAt) >= day0
      ).length;
      stats.users7 = users.filter(
        (u) => u.createdAt && new Date(u.createdAt) >= day7
      ).length;
    } else {
      stats.usersToday = users.length;
      stats.users7 = users.length;
    }

    const lowNokos =
      nokosBalance != null && nokosBalance < (settings.minDeposit || 10000);

    return NextResponse.json({
      success: true,
      data: {
        stats,
        nokosBalance,
        byfastPaidSum: byfastBalance,
        lowNokos,
        db: hasDatabase(),
        usersTotal: users.length,
        settings: {
          siteName: settings.siteName,
          maintenance: settings.maintenance,
          markupPct: settings.markupPct,
        },
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
