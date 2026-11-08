import { NextResponse } from "next/server";
import * as byfast from "@/lib/byfast";
import * as nokos from "@/lib/nokos";
import { listUsers, isPermanentStore } from "@/lib/user-store";
import { getSettings } from "@/lib/settings";
import { hasFirebase } from "@/lib/firebase";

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

    const users = await withTimeout(listUsers(), 5000, []);

    const nok = await withTimeout(
      nokos.getBalance().catch(() => ({ success: false as const, error: "timeout" })),
      4000,
      { success: false as const, error: "timeout" }
    );
    const nokosBalance =
      nok.success && nok.data ? Number(nok.data.balance ?? 0) : null;

    let byfastBalance: number | null = null;
    const txs = await withTimeout(
      byfast.listTransactions().catch(() => ({ success: false as const, data: [] as never[] })),
      4000,
      { success: false as const, data: [] as never[] }
    );
    if (txs.success && Array.isArray(txs.data)) {
      byfastBalance = txs.data
        .filter((t) => ["success", "paid", "settlement"].includes(String(t.status)))
        .reduce((s, t) => s + Number(t.amount || 0), 0);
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

    // User store = Redis; Firebase env boleh ada tapi DB NOT_FOUND
    const permanent = isPermanentStore();

    return NextResponse.json({
      success: true,
      data: {
        stats,
        nokosBalance,
        byfastPaidSum: byfastBalance,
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
