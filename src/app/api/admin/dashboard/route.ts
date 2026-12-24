import { NextRequest, NextResponse } from "next/server";
import * as byfast from "@/lib/byfast";
import * as supplier from "@/lib/supplier";
import { listUsers } from "@/lib/user-store";
import { getSettings } from "@/lib/settings";
import { hasFirebase } from "@/lib/firebase";
import { hasRedis } from "@/lib/redis";
import { listOrders } from "@/lib/orders";
import { listDeposits } from "@/lib/deposit-log";
import { requireAdminRequest } from "@/lib/admin-auth";
import { extractClientIp, isIpAllowed } from "@/lib/admin-ip";

export const runtime = "nodejs";
export const maxDuration = 15;

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/** Omzet hanya order yang OTP sukses */
function isOmzetOrder(o: { status?: string; otp?: string }) {
  const st = String(o.status || "").toUpperCase();
  if (st === "OTP_SUCCESS" || st === "STATUS_OK" || st === "OK" || st === "OTP_RECEIVED" || st === "COMPLETED") return true;
  if (o.otp && String(o.otp).trim()) return true;
  return false;
}

export async function GET(req: NextRequest) {
  if (!(await isIpAllowed(extractClientIp(req.headers)))) {
    return NextResponse.json({ success: false, error: "IP tidak diizinkan" }, { status: 403 });
  }
  const session = await requireAdminRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const settings = getSettings();

    const [users, orders, deposits, nok] = await Promise.all([
      withTimeout(listUsers(), 5000, []),
      withTimeout(listOrders(200).catch(() => []), 4000, []),
      withTimeout(listDeposits(100).catch(() => []), 4000, []),
      withTimeout(
        supplier.supplierBalance().catch(() => ({ success: false as const, error: "timeout" })),
        4000,
        { success: false as const, error: "timeout" }
      ),
    ]);

    const totalUserBalance = users.reduce((s, u) => s + Number(u.balance || 0), 0);

    // Field tetap nokosBalance agar UI admin (order/pending/kadaluarsa) tidak putus
    const nokosBalance =
      nok.success && (nok as { data?: { balance?: number } }).data
        ? Number((nok as { data?: { balance?: number } }).data!.balance ?? 0)
        : null;

    let byfastBalance: number | null = null;
    const kipayPaid = deposits.filter(
      (d) =>
        String(d.gateway || "").toLowerCase() === "kipay" &&
        /PAID|SUCCESS|MANUAL/i.test(String(d.status || ""))
    );
    const kipayPaidSum = kipayPaid.reduce((s, d) => s + Number(d.amount || 0), 0);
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

    const omzetAll = orders.filter(isOmzetOrder);
    const omzetToday = omzetAll.filter((o) => new Date(o.createdAt).getTime() >= t0);
    const omzet7 = omzetAll.filter((o) => new Date(o.createdAt).getTime() >= day7.getTime());

    const revenueToday = omzetToday.reduce((s, o) => s + Number(o.price || 0), 0);
    const revenue7 = omzet7.reduce((s, o) => s + Number(o.price || 0), 0);
    const revenue30 = omzetAll.reduce((s, o) => s + Number(o.price || 0), 0);

    const depositsPaidToday = deposits.filter(
      (d) =>
        String(d.status || "").toUpperCase() === "PAID" &&
        new Date(d.paidAt || d.createdAt || 0).getTime() >= t0
    ).length;

    const stats = {
      ordersToday: ordersToday.length,
      orders7: orders7.length,
      orders30: orders.length,
      omzetOrdersToday: omzetToday.length,
      omzetOrders7: omzet7.length,
      revenueToday,
      revenue7,
      revenue30,
      profitToday: revenueToday,
      profit7: revenue7,
      profit30: revenue30,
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

    for (let i = 6; i >= 0; i--) {
      const d = new Date(day0.getTime() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const dayOrders = orders.filter((o) => String(o.createdAt || "").slice(0, 10) === key);
      const dayOmzet = dayOrders.filter(isOmzetOrder);
      stats.chart.push({
        date: key,
        orders: dayOrders.length,
        revenue: dayOmzet.reduce((s, o) => s + Number(o.price || 0), 0),
      });
    }

    const svcMap = new Map<string, number>();
    for (const o of omzetAll) {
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
        kipayPaidSum,
        kipayPaidCount: kipayPaid.length,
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
        omzetNote: "Omzet hanya dihitung dari order dengan OTP sukses. Order batal/refund tidak termasuk.",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
