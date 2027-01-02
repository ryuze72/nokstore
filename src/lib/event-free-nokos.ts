/**
 * Event: deposit >= Rp10.000 → bonus 1x nokos gratis (1x per akun)
 * Berlaku sampai 3 Januari 2027 23:59:59 WIB (UTC+7)
 */
import { getRedis, hasRedis } from "./redis";
import { createReport } from "./reports";
import { getUserPublic } from "./user-store";

export const EVENT_END = new Date("2027-01-03T16:59:59.000Z"); // 23:59 WIB
export const EVENT_MIN_DEPOSIT = 10_000;

const CLAIM_KEY = (uid: string) => `event:free_nokos_claimed:${uid}`;
const CREDIT_KEY = (uid: string) => `event:free_nokos_credit:${uid}`;

export function isEventActive(now = new Date()): boolean {
  return now.getTime() <= EVENT_END.getTime();
}

export async function hasClaimedFreeNokos(userId: string): Promise<boolean> {
  const id = String(userId || "");
  if (!id || !hasRedis()) return false;
  try {
    const v = await getRedis()!.get(CLAIM_KEY(id));
    return v === "1" || v === 1 || v === true;
  } catch {
    return false;
  }
}

export async function getFreeNokosCredit(userId: string): Promise<number> {
  const id = String(userId || "");
  if (!id || !hasRedis()) return 0;
  try {
    const v = await getRedis()!.get(CREDIT_KEY(id));
    const n = Number(v || 0);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

/** Pakai 1 kredit gratis saat order. Return true jika berhasil dikonsumsi. */
export async function consumeFreeNokosCredit(userId: string): Promise<boolean> {
  const id = String(userId || "");
  if (!id || !hasRedis()) return false;
  try {
    const r = getRedis()!;
    const left = await r.decr(CREDIT_KEY(id));
    if (left < 0) {
      await r.set(CREDIT_KEY(id), "0");
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Kembalikan 1 kredit gratis jika order gagal/dibatalkan sebelum OTP (idempotent jika refId diisi). */
export async function restoreFreeNokosCredit(
  userId: string,
  refId?: string
): Promise<boolean> {
  const id = String(userId || "");
  if (!id || !hasRedis()) return false;
  try {
    const r = getRedis()!;
    if (refId) {
      const guardKey = `event:free_nokos_restore:${id}:${refId}`;
      const acquired = await r.set(guardKey, "1", { nx: true, ex: 90 * 86400 });
      if (!acquired) return false;
    }
    const cur = await getFreeNokosCredit(id);
    if (cur >= 1) return false;
    await r.incr(CREDIT_KEY(id));
    return true;
  } catch {
    return false;
  }
}

/**
 * Setelah deposit sukses >= 10k (event aktif, belum pernah klaim):
 * - beri 1 kredit nokos gratis
 * - tandai sudah klaim
 * - buat laporan otomatis "saya deposit 10k"
 */
export async function grantFreeNokosOnDeposit(opts: {
  userId: string;
  username?: string;
  amount: number;
  whatsapp?: string;
}): Promise<{ granted: boolean; reason?: string }> {
  if (!isEventActive()) return { granted: false, reason: "event_ended" };
  const amount = Number(opts.amount || 0);
  if (amount < EVENT_MIN_DEPOSIT) return { granted: false, reason: "amount_below" };

  const userId = String(opts.userId || "");
  if (!userId) return { granted: false, reason: "no_user" };
  if (!hasRedis()) return { granted: false, reason: "no_redis" };

  const r = getRedis()!;
  try {
    const exists = await r.get(CLAIM_KEY(userId));
    if (exists) return { granted: false, reason: "already_claimed" };
    await r.set(CLAIM_KEY(userId), "1");

    await r.set(CREDIT_KEY(userId), "1");

    let username = opts.username || "";
    let wa = String(opts.whatsapp || "").replace(/\s+/g, "");
    let balance = 0;
    try {
      const u = await getUserPublic(userId);
      if (u) {
        username = username || u.username || "";
        wa = wa || String(u.whatsapp || u.phone || "").replace(/\s+/g, "");
        balance = Number(u.balance || 0);
      }
    } catch {
      /* ignore */
    }
    if (!wa || wa.length < 8) wa = "620000000000";

    try {
      await createReport({
        userId,
        username: username || userId,
        passwordNote: "(event deposit)",
        whatsapp: wa,
        message: "saya deposit 10k",
        balance,
      });
    } catch (e) {
      console.error("[event-free-nokos] report", e);
    }

    return { granted: true };
  } catch (e) {
    console.error("[event-free-nokos] grant", e);
    return { granted: false, reason: e instanceof Error ? e.message : "error" };
  }
}
