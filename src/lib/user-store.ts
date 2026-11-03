/**
 * Permanent user store via Firebase Firestore.
 * Fallback in-memory jika Firebase env belum di-set.
 */
import { createHash, randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { col, getDb, hasFirebase } from "./firebase";

export type PublicUser = {
  id: string;
  username: string;
  balance: number;
  role: string;
  status: string;
  createdAt?: string;
};

type MemUser = {
  id: string;
  username: string;
  passwordHash: string;
  balance: number;
  role: string;
  status: string;
  createdAt: number;
};

declare global {
  // eslint-disable-next-line no-var
  var __perm_users: Map<string, MemUser> | undefined;
  // eslint-disable-next-line no-var
  var __perm_sessions: Map<string, string> | undefined;
  // eslint-disable-next-line no-var
  var __perm_locks: Map<string, Promise<void>> | undefined;
  // eslint-disable-next-line no-var
  var __perm_credited: Set<string> | undefined;
}

function usersMap() {
  if (!globalThis.__perm_users) globalThis.__perm_users = new Map();
  return globalThis.__perm_users;
}
function sessions() {
  if (!globalThis.__perm_sessions) globalThis.__perm_sessions = new Map();
  return globalThis.__perm_sessions;
}
function locks() {
  if (!globalThis.__perm_locks) globalThis.__perm_locks = new Map();
  return globalThis.__perm_locks;
}
function credited() {
  if (!globalThis.__perm_credited) globalThis.__perm_credited = new Set();
  return globalThis.__perm_credited;
}

function hash(pw: string) {
  return createHash("sha256").update(`nok:${pw}`).digest("hex");
}

async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const map = locks();
  const prev = map.get(userId) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  map.set(
    userId,
    prev.then(() => gate)
  );
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function toPublic(u: {
  id: string;
  username: string;
  balance: number;
  role: string;
  status?: string;
  createdAt?: Date | number | string | { toDate?: () => Date };
}): PublicUser {
  let createdAt: string | undefined;
  if (u.createdAt) {
    if (typeof u.createdAt === "string") createdAt = u.createdAt;
    else if (typeof u.createdAt === "number") createdAt = new Date(u.createdAt).toISOString();
    else if (u.createdAt instanceof Date) createdAt = u.createdAt.toISOString();
    else if (typeof u.createdAt === "object" && u.createdAt.toDate)
      createdAt = u.createdAt.toDate().toISOString();
  }
  return {
    id: u.id,
    username: u.username,
    balance: Number(u.balance || 0),
    role: u.role || "user",
    status: u.status || "ACTIVE",
    createdAt,
  };
}

export async function register(
  username: string,
  password: string
): Promise<{ success: true; user: PublicUser; token: string } | { success: false; error: string }> {
  const name = String(username || "").trim().toLowerCase();
  const pw = String(password || "");
  if (name.length < 3) return { success: false, error: "Username min 3 karakter" };
  if (pw.length < 4) return { success: false, error: "Password min 4 karakter" };
  if (!/^[a-z0-9_]+$/.test(name))
    return { success: false, error: "Username hanya huruf, angka, underscore" };

  const db = getDb();
  if (db) {
    try {
      const q = await db.collection(col.users).where("username", "==", name).limit(1).get();
      if (!q.empty) return { success: false, error: "Username sudah dipakai" };

      const ref = db.collection(col.users).doc();
      const data = {
        username: name,
        passwordHash: hash(pw),
        balance: 0,
        role: "user",
        status: "ACTIVE",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      await ref.set(data);
      const user = toPublic({
        id: ref.id,
        username: name,
        balance: 0,
        role: "user",
        status: "ACTIVE",
        createdAt: Date.now(),
      });
      return { success: true, user, token: createSession(ref.id) };
    } catch (e) {
      console.error("[register firebase]", e);
      return { success: false, error: "Gagal daftar (Firebase)" };
    }
  }

  // memory fallback
  const id = `u_${name}`;
  if (usersMap().has(id) || [...usersMap().values()].some((u) => u.username === name))
    return { success: false, error: "Username sudah dipakai" };
  const rec: MemUser = {
    id,
    username: name,
    passwordHash: hash(pw),
    balance: 0,
    role: "user",
    status: "ACTIVE",
    createdAt: Date.now(),
  };
  usersMap().set(id, rec);
  return { success: true, user: toPublic(rec), token: createSession(id) };
}

export async function login(
  username: string,
  password: string
): Promise<{ success: true; user: PublicUser; token: string } | { success: false; error: string }> {
  const name = String(username || "").trim().toLowerCase();
  const db = getDb();

  if (db) {
    try {
      const q = await db.collection(col.users).where("username", "==", name).limit(1).get();
      if (q.empty) return { success: false, error: "Username atau password salah" };
      const doc = q.docs[0]!;
      const data = doc.data();
      if (data.passwordHash !== hash(password))
        return { success: false, error: "Username atau password salah" };
      if (data.status === "BANNED" || data.status === "SUSPENDED")
        return { success: false, error: "Akun ditangguhkan" };
      return {
        success: true,
        user: toPublic({ id: doc.id, ...data } as Parameters<typeof toPublic>[0]),
        token: createSession(doc.id),
      };
    } catch (e) {
      console.error("[login firebase]", e);
      return { success: false, error: "Gagal login (Firebase)" };
    }
  }

  const rec =
    usersMap().get(`u_${name}`) ||
    [...usersMap().values()].find((u) => u.username === name);
  if (!rec || rec.passwordHash !== hash(password))
    return { success: false, error: "Username atau password salah" };
  if (rec.status === "BANNED" || rec.status === "SUSPENDED")
    return { success: false, error: "Akun ditangguhkan" };
  return { success: true, user: toPublic(rec), token: createSession(rec.id) };
}

function createSession(userId: string) {
  const token = randomBytes(24).toString("hex");
  sessions().set(token, userId);
  return token;
}

export function logout(token: string) {
  sessions().delete(token);
}

export async function userFromToken(token?: string | null): Promise<PublicUser | null> {
  if (!token) return null;
  const uid = sessions().get(token);
  if (!uid) return null;
  return getUserPublic(uid);
}

export async function getUserPublic(id: string): Promise<PublicUser | null> {
  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(id).get();
      if (!doc.exists) return null;
      return toPublic({ id: doc.id, ...doc.data() } as Parameters<typeof toPublic>[0]);
    } catch {
      return null;
    }
  }
  const rec = usersMap().get(id);
  return rec ? toPublic(rec) : null;
}

export async function listUsers(): Promise<PublicUser[]> {
  const db = getDb();
  if (db) {
    try {
      const snap = await db.collection(col.users).orderBy("username").limit(500).get();
      return snap.docs.map((d) =>
        toPublic({ id: d.id, ...d.data() } as Parameters<typeof toPublic>[0])
      );
    } catch (e) {
      console.error("[listUsers]", e);
      return [];
    }
  }
  return [...usersMap().values()].map(toPublic).sort((a, b) => a.username.localeCompare(b.username));
}

export async function creditUser(
  userId: string,
  amount: number,
  reason: string,
  refId?: string,
  adminId?: string
): Promise<{ success: boolean; balance?: number; error?: string; already?: boolean }> {
  const amt = Math.round(Number(amount) || 0);
  if (amt === 0) return { success: false, error: "Nominal invalid" };

  return withUserLock(userId, async () => {
    const db = getDb();
    if (db) {
      try {
        if (refId) {
          const ledId = `${userId}_${reason}_${refId}`;
          const led = await db.collection(col.ledger).doc(ledId).get();
          if (led.exists) {
            const u = await db.collection(col.users).doc(userId).get();
            return { success: true, balance: Number(u.data()?.balance || 0), already: true };
          }
        }

        const balance = await db.runTransaction(async (tx) => {
          const ref = db.collection(col.users).doc(userId);
          const snap = await tx.get(ref);
          if (!snap.exists) throw new Error("User tidak ditemukan");
          const cur = Number(snap.data()?.balance || 0);
          const next = cur + amt;
          tx.update(ref, {
            balance: next,
            updatedAt: FieldValue.serverTimestamp(),
          });
          if (refId) {
            const ledId = `${userId}_${reason}_${refId}`;
            tx.set(db.collection(col.ledger).doc(ledId), {
              userId,
              delta: amt,
              balance: next,
              reason,
              refId,
              adminId: adminId || null,
              createdAt: FieldValue.serverTimestamp(),
            });
          } else {
            tx.set(db.collection(col.ledger).doc(), {
              userId,
              delta: amt,
              balance: next,
              reason,
              adminId: adminId || null,
              createdAt: FieldValue.serverTimestamp(),
            });
          }
          return next;
        });

        return { success: true, balance, already: false };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e.message : "Gagal kredit" };
      }
    }

    const rec = usersMap().get(userId);
    if (!rec) return { success: false, error: "User tidak ditemukan" };
    if (refId) {
      const key = `${userId}:${reason}:${refId}`;
      if (credited().has(key)) return { success: true, balance: rec.balance, already: true };
      credited().add(key);
    }
    rec.balance = Math.max(0, rec.balance + amt);
    usersMap().set(userId, rec);
    return { success: true, balance: rec.balance, already: false };
  });
}

export async function debitUser(
  userId: string,
  amount: number,
  reason = "order"
): Promise<{ success: boolean; balance?: number; error?: string }> {
  const amt = Math.round(Number(amount) || 0);
  if (amt <= 0) return { success: false, error: "Nominal invalid" };

  return withUserLock(userId, async () => {
    const db = getDb();
    if (db) {
      try {
        const balance = await db.runTransaction(async (tx) => {
          const ref = db.collection(col.users).doc(userId);
          const snap = await tx.get(ref);
          if (!snap.exists) throw new Error("User tidak ditemukan");
          const cur = Number(snap.data()?.balance || 0);
          if (cur < amt) throw new Error("Saldo user tidak cukup");
          const next = cur - amt;
          tx.update(ref, {
            balance: next,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.set(db.collection(col.ledger).doc(), {
            userId,
            delta: -amt,
            balance: next,
            reason,
            createdAt: FieldValue.serverTimestamp(),
          });
          return next;
        });
        return { success: true, balance };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e.message : "Gagal debit" };
      }
    }

    const rec = usersMap().get(userId);
    if (!rec) return { success: false, error: "User tidak ditemukan" };
    if (rec.balance < amt) return { success: false, error: "Saldo user tidak cukup" };
    rec.balance -= amt;
    usersMap().set(userId, rec);
    return { success: true, balance: rec.balance };
  });
}

export async function setUserStatus(userId: string, status: "ACTIVE" | "SUSPENDED" | "BANNED") {
  const db = getDb();
  if (db) {
    await db.collection(col.users).doc(userId).update({
      status,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return getUserPublic(userId);
  }
  const rec = usersMap().get(userId);
  if (!rec) return null;
  rec.status = status;
  usersMap().set(userId, rec);
  return toPublic(rec);
}

export function isPermanentStore() {
  return hasFirebase();
}
