import { NextResponse } from "next/server";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";
import { listUsers, isPermanentStore } from "@/lib/user-store";
import { getSettings } from "@/lib/settings";
import { hasFirebase } from "@/lib/firebase";

export const runtime = "nodejs";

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
        byfastBalance = txs.data
          .filter((t) => ["success", "paid", "settlement"].includes(t.status))
          .reduce((s, t) => s + Number(t.amount || 0), 0);
      }
    } catch {
      /* ignore */
    }

    const stats = {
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

    const day0 = new Date();
    day0.setHours(0, 0, 0, 0);
    const day7 = new Date(day0.getTime() - 7 * 86400000);
    stats.usersToday = users.filter(
      (u) => u.createdAt && new Date(u.createdAt) >= day0
    ).length;
    stats.users7 = users.filter(
      (u) => u.createdAt && new Date(u.createdAt) >= day7
    ).length;

    const lowNokos =
      nokosBalance != null && nokosBalance < (settings.minDeposit || 10000);

    return NextResponse.json({
      success: true,
      data: {
        stats,
        nokosBalance,
        byfastPaidSum: byfastBalance,
        lowNokos,
        db: isPermanentStore() || hasFirebase(),
        store: hasFirebase() ? "firebase" : "memory",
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
