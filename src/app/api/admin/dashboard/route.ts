import { NextResponse } from "next/server";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";
import { listUsers } from "@/lib/user-store";
import { getSettings } from "@/lib/settings";
import { hasFirebase } from "@/lib/firebase";
import { hasRedis } from "@/lib/redis";
import { listOrders } from "@/lib/orders";
import { listDeposits } from "@/lib/deposit-log";

export const runtime = "nodejs";
export const maxDuration = 15;

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export async function GET() {
  try {
    const settings = getSettings();

    const [users, orders, deposits, nok] = await Promise.all([
      withTimeout(listUsers(), 5000, []),
      withTimeout(listOrders(200).catch(() => []), 4000, []),
      withTimeout(listDeposits(100).catch(() => []), 4000, []),
      withTimeout(
        nokos.getBalance().catch(() => ({ success: false as const, error: "timeout" })),
        4000,
        { success: false as const, error: "timeout" }
      ),
    ]);

    const totalUserBalance = users.reduce((s, u) => s + Number(u.balance || 0), 0);

    const nokosBalance =
      nok.success && nok.data ? Number(nok.data.balance ?? 0) : null;

    let byfastBalance: number | null = null;
    const txs = await withTimeout(
      byfast.listTransactions().catch(() => ({ success: false as const, data: [] as never[] })),
      3000,
      { success: false as const, data: [] as never[] }
    );
    if (txs.success && Array.isArray(txs.data)) {
      byfastBalance = txs.data
        .filter((t) => ["success", "paid", "settlement"].includes(String(t.status)))
        .reduce((s, t) => s + Number(t.amount || 0), 0);
    }

    const day0 = new Date();
    day0.setHours(0, 0, 0, 0);
    const day7 = new Date(day0.getTime() - 7 * 86400000);
    const t0 = day0.getTime();

    const ordersToday = orders.filter((o) => new Date(o.createdAt).getTime() >= t0);
    const orders7 = orders.filter((o) => new Date(o.createdAt).getTime() >= day7.getTime());

    const revenueToday = ordersToday.reduce((s, o) => s + Number(o.price || 0), 0);
    const revenue7 = orders7.reduce((s, o) => s + Number(o.price || 0), 0);

    const depositsPaidToday = deposits.filter(
      (d) =>
        String(d.status || "").toUpperCase() === "PAID" &&
        new Date(d.paidAt || d.createdAt || 0).getTime() >= t0
    ).length;

    const stats = {
      ordersToday: ordersToday.length,
      orders7: orders7.length,
      orders30: orders.length,
      revenueToday,
      revenue7,
      revenue30: orders.reduce((s, o) => s + Number(o.price || 0), 0),
      profitToday: revenueToday,
      profit7: revenue7,
      profit30: orders.reduce((s, o) => s + Number(o.price || 0), 0),
      depositsToday: deposits.filter(
        (d) => new Date(d.createdAt || 0).getTime() >= t0
      ).length,
      depositsPaidToday,
      usersToday: users.filter(
        (u) => u.createdAt && new Date(u.createdAt) >= day0
      ).length,
      users7: users.filter(
        (u) => u.createdAt && new Date(u.createdAt) >= day7
      ).length,
      usersTotal: users.length,
      totalUserBalance,
      topServices: [] as { service: string; count: number }[],
      chart: [] as { date: string; orders: number; revenue: number }[],
    };

    // chart 7 hari
    for (let i = 6; i >= 0; i--) {
      const d = new Date(day0.getTime() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const dayOrders = orders.filter((o) => String(o.createdAt || "").slice(0, 10) === key);
      stats.chart.push({
        date: key,
        orders: dayOrders.length,
        revenue: dayOrders.reduce((s, o) => s + Number(o.price || 0), 0),
      });
    }

    const svcMap = new Map<string, number>();
    for (const o of orders) {
      const k = o.serviceName || o.service || "?";
      svcMap.set(k, (svcMap.get(k) || 0) + 1);
    }
    stats.topServices = [...svcMap.entries()]
      .map(([service, count]) => ({ service, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const lowNokos =
      nokosBalance != null && nokosBalance < (settings.minDeposit || 10000);

    const permanent = hasRedis();

    return NextResponse.json({
      success: true,
      data: {
        stats,
        nokosBalance,
        byfastPaidSum: byfastBalance,
        totalUserBalance,
        lowNokos,
        db: permanent,
        store: permanent ? "redis" : hasFirebase() ? "firebase" : "memory",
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
