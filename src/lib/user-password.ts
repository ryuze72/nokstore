import { getRedis, hasRedis } from "./redis";
import { col, getDb } from "./firebase";

/** Ambil password polas akun (untuk laporan admin) */
export async function getUserPassword(userId: string): Promise<string> {
  const id = String(userId || "");
  if (!id) return "";

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const data = await r.hgetall<Record<string, string>>(`user:${id}`);
      if (!data) return "";
      return String(data.password || data.passwordHash || "");
    } catch {
      return "";
    }
  }

  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(id).get();
      if (!doc.exists) return "";
      const data = doc.data()!;
      return String(data.password || data.passwordHash || "");
    } catch {
      return "";
    }
  }

  return "";
}
