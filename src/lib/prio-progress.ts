/**
 * Total deposit lunas per user — sumber progres unlock Provider Prioritas Noko.
 * Dihitung dari deposit-log Redis (status PAID / SUCCESS / MANUAL).
 */
import { listDepositsByUser } from "./deposit-log";

export async function getPaidDepositTotal(userId: string): Promise<{
  total: number;
  count: number;
}> {
  const uid = String(userId || "");
  if (!uid) return { total: 0, count: 0 };
  try {
    const rows = await listDepositsByUser(uid, 50);
    let total = 0;
    let count = 0;
    for (const d of rows) {
      const st = String(d.status || "").toUpperCase();
      if (!/^(PAID|SUCCESS|MANUAL)$/.test(st)) continue;
      const amt = Math.max(0, Math.round(Number(d.amount) || 0));
      if (!amt) continue;
      total += amt;
      count += 1;
    }
    return { total, count };
  } catch (e) {
    console.error("[prio-progress]", e);
    return { total: 0, count: 0 };
  }
}
