/**
 * Referral — kode = username (unik, mudah diingat).
 * Link: https://nokstore.vercel.app/?ref=username
 */
import { getRedis, hasRedis } from "./redis";
import { col, getDb } from "./firebase";

function norm(code: string) {
  return String(code || "")
    .trim()
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/[^a-z0-9_]/g, "");
}

/** Cek apakah kode referral valid (user pengajak ada) */
export async function resolveReferrer(
  code?: string | null
): Promise<{ id: string; username: string } | null> {
  const c = norm(code || "");
  if (!c || c.length < 3) return null;

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const data = await r.hgetall<Record<string, string>>(`user:${c}`);
      if (data && data.username) {
        return { id: c, username: data.username };
      }
    } catch (e) {
      console.error("[referral.resolve redis]", e);
    }
  }

  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(c).get();
      if (doc.exists) {
        const data = doc.data()!;
        return { id: doc.id, username: String(data.username || c) };
      }
    } catch (e) {
      console.error("[referral.resolve fb]", e);
    }
  }

  return null;
}

/** Simpan referredBy ke user baru + hitung referral pengajak */
export async function attachReferral(
  newUserId: string,
  referralCode?: string | null
): Promise<{ ok: boolean; referrer?: string; error?: string }> {
  const self = norm(newUserId);
  const code = norm(referralCode || "");
  if (!code) return { ok: true };
  if (code === self) return { ok: false, error: "Tidak bisa pakai kode sendiri" };

  const ref = await resolveReferrer(code);
  if (!ref) return { ok: false, error: "Kode referral tidak ditemukan" };

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.hset(`user:${self}`, {
        referredBy: ref.id,
        referralCode: self, // kode sendiri = username
      });
      await r.hincrby(`user:${ref.id}`, "referralCount", 1);
      await r.sadd(`referrals:${ref.id}`, self);
      return { ok: true, referrer: ref.username };
    } catch (e) {
      console.error("[referral.attach redis]", e);
      return { ok: false, error: "Gagal simpan referral" };
    }
  }

  const db = getDb();
  if (db) {
    try {
      await db.collection(col.users).doc(self).set(
        { referredBy: ref.id, referralCode: self },
        { merge: true }
      );
      await db
        .collection(col.users)
        .doc(ref.id)
        .set(
          { referralCount: (await db.collection(col.users).doc(ref.id).get()).data()?.referralCount
            ? Number((await db.collection(col.users).doc(ref.id).get()).data()?.referralCount || 0) + 1
            : 1 },
          { merge: true }
        );
      return { ok: true, referrer: ref.username };
    } catch (e) {
      console.error("[referral.attach fb]", e);
      return { ok: false, error: "Gagal simpan referral" };
    }
  }

  return { ok: true, referrer: ref.username };
}

export function referralLink(username: string, origin?: string) {
  const base = (origin || "https://nokstore.vercel.app").replace(/\/$/, "");
  return `${base}/?ref=${encodeURIComponent(norm(username))}`;
}
