import { getRedis, hasRedis } from "./redis";
import { col, getDb } from "./firebase";
import { getUserPublic, type PublicUser } from "./user-store";

/** Ubah role user (admin/user) */
export async function setUserRole(
  userId: string,
  role: string
): Promise<PublicUser | null> {
  const id = String(userId || "");
  const rname = String(role || "user").toLowerCase() === "admin" ? "admin" : "user";
  if (!id) return null;

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const key = `user:${id}`;
      const data = await r.hgetall<Record<string, string>>(key);
      if (!data || !data.username) return null;
      await r.hset(key, { role: rname });
      return getUserPublic(id);
    } catch {
      return null;
    }
  }

  const db = getDb();
  if (db) {
    try {
      await db.collection(col.users).doc(id).update({ role: rname });
      return getUserPublic(id);
    } catch {
      return null;
    }
  }
  return null;
}

/** Hapus user dari store */
export async function deleteUser(
  userId: string
): Promise<{ success: boolean; error?: string }> {
  const id = String(userId || "");
  if (!id) return { success: false, error: "userId wajib" };

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.del(`user:${id}`);
      await r.srem("users:index", id);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "gagal hapus" };
    }
  }

  const db = getDb();
  if (db) {
    try {
      await db.collection(col.users).doc(id).delete();
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "gagal hapus" };
    }
  }

  return { success: false, error: "Store tidak tersedia" };
}
