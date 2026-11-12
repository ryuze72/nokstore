/**
 * Referral codes — BUKAN username (privasi).
 * Format: 6 karakter mudah dibaca, contoh NOK7K2 / M4PQ8X
 * Link: https://nokstore.vercel.app/?ref=NOK7K2
 */
import { randomBytes } from "node:crypto";
import { getRedis, hasRedis } from "./redis";
import { col, getDb } from "./firebase";

// Hindari 0/O, 1/I/L biar tidak salah baca
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normCode(code: string) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Generate kode unik 6 karakter */
export function generateReferralCode(): string {
  const bytes = randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return out;
}

async function codeExists(code: string): Promise<boolean> {
  const c = normCode(code);
  if (!c) return false;

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const uid = await r.get<string>(`refcode:${c}`);
      if (uid) return true;
    } catch {
      /* ignore */
    }
  }

  const db = getDb();
  if (db) {
    try {
      const snap = await db
        .collection(col.users)
        .where("referralCode", "==", c)
        .limit(1)
        .get();
      if (!snap.empty) return true;
    } catch {
      /* ignore */
    }
  }
  return false;
}

/** Buat kode yang belum dipakai */
export async function allocateReferralCode(): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const code = generateReferralCode();
    if (!(await codeExists(code))) return code;
  }
  // fallback lebih panjang
  return generateReferralCode() + generateReferralCode().slice(0, 2);
}

/** Cari pengajak dari kode referral (bukan username) */
export async function resolveReferrer(
  code?: string | null
): Promise<{ id: string; username: string; referralCode: string } | null> {
  const c = normCode(code || "");
  if (!c || c.length < 4) return null;

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const uid = await r.get<string>(`refcode:${c}`);
      if (uid) {
        const data = await r.hgetall<Record<string, string>>(`user:${uid}`);
        if (data && data.username) {
          return {
            id: String(uid),
            username: data.username,
            referralCode: c,
          };
        }
      }
    } catch (e) {
      console.error("[referral.resolve redis]", e);
    }
  }

  const db = getDb();
  if (db) {
    try {
      const snap = await db
        .collection(col.users)
        .where("referralCode", "==", c)
        .limit(1)
        .get();
      if (!snap.empty) {
        const doc = snap.docs[0]!;
        const data = doc.data();
        return {
          id: doc.id,
          username: String(data.username || doc.id),
          referralCode: c,
        };
      }
    } catch (e) {
      console.error("[referral.resolve fb]", e);
    }
  }

  return null;
}

/** Assign kode referral ke user baru + index */
export async function assignOwnReferralCode(userId: string): Promise<string> {
  const id = String(userId || "").trim().toLowerCase();
  const code = await allocateReferralCode();

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.hset(`user:${id}`, { referralCode: code });
      await r.set(`refcode:${code}`, id);
    } catch (e) {
      console.error("[referral.assign redis]", e);
    }
  }

  const db = getDb();
  if (db) {
    try {
      await db.collection(col.users).doc(id).set({ referralCode: code }, { merge: true });
    } catch (e) {
      console.error("[referral.assign fb]", e);
    }
  }

  return code;
}

/** Simpan referredBy ke user baru + hitung referral pengajak */
export async function attachReferral(
  newUserId: string,
  referralCode?: string | null
): Promise<{ ok: boolean; referrer?: string; error?: string }> {
  const self = String(newUserId || "").trim().toLowerCase();
  const code = normCode(referralCode || "");
  if (!code) return { ok: true };

  const ref = await resolveReferrer(code);
  if (!ref) return { ok: false, error: "Kode referral tidak ditemukan" };
  if (ref.id === self) return { ok: false, error: "Tidak bisa pakai kode sendiri" };

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.hset(`user:${self}`, { referredBy: ref.id });
      await r.hincrby(`user:${ref.id}`, "referralCount", 1);
      await r.sadd(`referrals:${ref.id}`, self);
      return { ok: true, referrer: ref.referralCode };
    } catch (e) {
      console.error("[referral.attach redis]", e);
      return { ok: false, error: "Gagal simpan referral" };
    }
  }

  const db = getDb();
  if (db) {
    try {
      await db.collection(col.users).doc(self).set({ referredBy: ref.id }, { merge: true });
      const refDoc = await db.collection(col.users).doc(ref.id).get();
      const prev = Number(refDoc.data()?.referralCount || 0);
      await db.collection(col.users).doc(ref.id).set({ referralCount: prev + 1 }, { merge: true });
      return { ok: true, referrer: ref.referralCode };
    } catch (e) {
      console.error("[referral.attach fb]", e);
      return { ok: false, error: "Gagal simpan referral" };
    }
  }

  return { ok: true, referrer: ref.referralCode };
}

/** Ambil kode referral milik user (buat kalau belum ada) */
export async function getOrCreateReferralCode(userId: string): Promise<string> {
  const id = String(userId || "").trim().toLowerCase();
  if (!id) return "";

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const data = await r.hgetall<Record<string, string>>(`user:${id}`);
      const existing = normCode(data?.referralCode || "");
      if (existing) return existing;
    } catch {
      /* ignore */
    }
  }

  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(id).get();
      const existing = normCode(String(doc.data()?.referralCode || ""));
      if (existing) return existing;
    } catch {
      /* ignore */
    }
  }

  return assignOwnReferralCode(id);
}

export function referralLink(code: string, origin?: string) {
  const base = (origin || "https://nokstore.vercel.app").replace(/\/$/, "");
  return `${base}/?ref=${encodeURIComponent(normCode(code))}`;
}
