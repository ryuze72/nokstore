/**
 * Permanent user store:
 * 1) Upstash Redis (prioritas — stabil di Vercel)
 * 2) Firebase Firestore (jika Redis belum di-set)
 * 3) Memory fallback
 */
import { createHash, randomBytes } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { col, getDb, getFirebaseInitError, hasFirebase } from "./firebase";
import { getRedis, hasRedis } from "./redis";

export type PublicUser = {
  id: string;
  username: string;
  balance: number;
  role: string;
  status: string;
  createdAt?: string;
};

export type LedgerEntry = {
  at: string;
  type: "credit" | "debit";
  amount: number;
  balanceAfter: number;
  reason: string;
  ref?: string;
};

type StoredUser = {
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
  var __perm_users: Map<string, StoredUser> | undefined;
  // eslint-disable-next-line no-var
  var __perm_sessions: Map<string, string> | undefined;
  // eslint-disable-next-line no-var
  var __perm_locks: Map<string, Promise<void>> | undefined;
  // eslint-disable-next-line no-var
  var __perm_credited: Set<string> | undefined;
  // eslint-disable-next-line no-var
  var __perm_ledger: Map<string, LedgerEntry[]> | undefined;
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
function memLedger() {
  if (!globalThis.__perm_ledger) globalThis.__perm_ledger = new Map();
  return globalThis.__perm_ledger;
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

function toPublic(u: StoredUser | {
  id: string;
  username: string;
  balance: number;
  role: string;
  status?: string;
  createdAt?: number | string;
}): PublicUser {
  return {
    id: u.id,
    username: u.username,
    balance: Number(u.balance || 0),
    role: u.role || "user",
    status: u.status || "ACTIVE",
    createdAt:
      typeof u.createdAt === "number"
        ? new Date(u.createdAt).toISOString()
        : u.createdAt
          ? String(u.createdAt)
          : undefined,
  };
}

const RK = {
  user: (id: string) => `user:${id}`,
  index: "users:index",
  ledger: (id: string) => `ledger:${id}`,
  events: (id: string) => `ledger:events:${id}`,
};

async function pushLedgerEvent(userId: string, entry: LedgerEntry) {
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.lpush(RK.events(userId), JSON.stringify(entry));
      await r.ltrim(RK.events(userId), 0, 99);
      return;
    } catch (e) {
      console.error("[ledger redis]", e);
    }
  }
  const arr = memLedger().get(userId) || [];
  arr.unshift(entry);
  if (arr.length > 100) arr.length = 100;
  memLedger().set(userId, arr);
}

export async function listUserLedger(userId: string, limit = 50): Promise<LedgerEntry[]> {
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(RK.events(userId), 0, limit - 1)) as string[];
      return (raw || [])
        .map((s) => {
          try {
            return JSON.parse(typeof s === "string" ? s : String(s)) as LedgerEntry;
          } catch {
            return null;
          }
        })
        .filter(Boolean) as LedgerEntry[];
    } catch {
      return [];
    }
  }
  return (memLedger().get(userId) || []).slice(0, limit);
}

async function redisGetUser(id: string): Promise<StoredUser | null> {
  const r = getRedis();
  if (!r) return null;
  const data = await r.hgetall<Record<string, string>>(RK.user(id));
  if (!data || !data.username) return null;
  return {
    id,
    username: data.username,
    passwordHash: data.passwordHash || "",
    balance: Number(data.balance || 0),
    role: data.role || "user",
    status: data.status || "ACTIVE",
    createdAt: Number(data.createdAt || Date.now()),
  };
}

async function redisSaveUser(u: StoredUser) {
  const r = getRedis();
  if (!r) return;
  await r.hset(RK.user(u.id), {
    username: u.username,
    passwordHash: u.passwordHash,
    balance: String(u.balance),
    role: u.role,
    status: u.status,
    createdAt: String(u.createdAt),
  });
  await r.sadd(RK.index, u.id);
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

  const id = name;

  if (hasRedis()) {
    try {
      const existing = await redisGetUser(id);
      if (existing) return { success: false, error: "Username sudah dipakai" };
      const rec: StoredUser = {
        id,
        username: name,
        passwordHash: hash(pw),
        balance: 0,
        role: "user",
        status: "ACTIVE",
        createdAt: Date.now(),
      };
      await redisSaveUser(rec);
      return { success: true, user: toPublic(rec), token: createSession(id) };
    } catch (e) {
      console.error("[register redis]", e);
      return {
        success: false,
        error: e instanceof Error ? e.message : "Gagal daftar (Redis)",
      };
    }
  }

  const db = getDb();
  if (hasFirebase() && db) {
    try {
      const ref = db.collection(col.users).doc(name);
      const exists = await ref.get();
      if (exists.exists) return { success: false, error: "Username sudah dipakai" };
      await ref.set({
        username: name,
        passwordHash: hash(pw),
        balance: 0,
        role: "user",
        status: "ACTIVE",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      const user = toPublic({
        id: name,
        username: name,
        balance: 0,
        role: "user",
        status: "ACTIVE",
        createdAt: Date.now(),
      });
      return { success: true, user, token: createSession(name) };
    } catch (e) {
      console.error("[register firebase]", e);
      return {
        success: false,
        error:
          getFirebaseInitError() ||
          (e instanceof Error ? e.message : "Gagal daftar Firebase"),
      };
    }
  }

  if (hasFirebase() && !db) {
    return {
      success: false,
      error:
        getFirebaseInitError() ||
        "Firebase belum siap. Set UPSTASH_REDIS_REST_URL + TOKEN (lebih mudah).",
    };
  }

  if (usersMap().has(id)) return { success: false, error: "Username sudah dipakai" };
  const rec: StoredUser = {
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

  if (hasRedis()) {
    try {
      const rec = await redisGetUser(name);
      if (!rec || rec.passwordHash !== hash(password))
        return { success: false, error: "Username atau password salah" };
      if (rec.status === "BANNED" || rec.status === "SUSPENDED")
        return { success: false, error: "Akun ditangguhkan" };
      return { success: true, user: toPublic(rec), token: createSession(rec.id) };
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : "Gagal login (Redis)",
      };
    }
  }

  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(name).get();
      if (!doc.exists) return { success: false, error: "Username atau password salah" };
      const data = doc.data()!;
      if (data.passwordHash !== hash(password))
        return { success: false, error: "Username atau password salah" };
      if (data.status === "BANNED" || data.status === "SUSPENDED")
        return { success: false, error: "Akun ditangguhkan" };
      return {
        success: true,
        user: toPublic({
          id: doc.id,
          username: String(data.username),
          balance: Number(data.balance || 0),
          role: String(data.role || "user"),
          status: String(data.status || "ACTIVE"),
          createdAt: Date.now(),
        }),
        token: createSession(doc.id),
      };
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : "Gagal login Firebase",
      };
    }
  }

  const rec = usersMap().get(name);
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
  if (hasRedis()) {
    const rec = await redisGetUser(id);
    return rec ? toPublic(rec) : null;
  }
  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(id).get();
      if (!doc.exists) return null;
      const data = doc.data()!;
      return toPublic({
        id: doc.id,
        username: String(data.username),
        balance: Number(data.balance || 0),
        role: String(data.role || "user"),
        status: String(data.status || "ACTIVE"),
      });
    } catch {
      return null;
    }
  }
  const rec = usersMap().get(id);
  return rec ? toPublic(rec) : null;
}

export async function listUsers(): Promise<PublicUser[]> {
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const ids = (await r.smembers(RK.index)) as string[];
      const out: PublicUser[] = [];
      for (const id of ids) {
        const u = await redisGetUser(id);
        if (u) out.push(toPublic(u));
      }
      return out.sort((a, b) => a.username.localeCompare(b.username));
    } catch {
      return [];
    }
  }
  const db = getDb();
  if (db) {
    try {
      const snap = await db.collection(col.users).limit(500).get();
      return snap.docs
        .map((d) => {
          const data = d.data();
          return toPublic({
            id: d.id,
            username: String(data.username),
            balance: Number(data.balance || 0),
            role: String(data.role || "user"),
            status: String(data.status || "ACTIVE"),
          });
        })
        .sort((a, b) => a.username.localeCompare(b.username));
    } catch {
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
  _adminId?: string
): Promise<{ success: boolean; balance?: number; error?: string; already?: boolean }> {
  const amt = Math.round(Number(amount) || 0);
  if (amt === 0) return { success: false, error: "Nominal invalid" };

  return withUserLock(userId, async () => {
    if (hasRedis()) {
      try {
        const r = getRedis()!;
        if (refId) {
          const ledKey = RK.ledger(`${userId}:${reason}:${refId}`);
          const done = await r.get(ledKey);
          if (done) {
            const u = await redisGetUser(userId);
            return { success: true, balance: u?.balance ?? 0, already: true };
          }
        }
        const rec = await redisGetUser(userId);
        if (!rec) return { success: false, error: "User tidak ditemukan" };
        rec.balance = Math.max(0, rec.balance + amt);
        await redisSaveUser(rec);
        if (refId) {
          await r.set(RK.ledger(`${userId}:${reason}:${refId}`), "1");
        }
        await pushLedgerEvent(userId, {
          at: new Date().toISOString(),
          type: "credit",
          amount: amt,
          balanceAfter: rec.balance,
          reason,
          ref: refId,
        });
        return { success: true, balance: rec.balance, already: false };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e.message : "Gagal kredit" };
      }
    }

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
          const next = Number(snap.data()?.balance || 0) + amt;
          tx.update(ref, { balance: next, updatedAt: FieldValue.serverTimestamp() });
          return next;
        });
        await pushLedgerEvent(userId, {
          at: new Date().toISOString(),
          type: "credit",
          amount: amt,
          balanceAfter: balance,
          reason,
          ref: refId,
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
    await pushLedgerEvent(userId, {
      at: new Date().toISOString(),
      type: "credit",
      amount: amt,
      balanceAfter: rec.balance,
      reason,
      ref: refId,
    });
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
    if (hasRedis()) {
      const rec = await redisGetUser(userId);
      if (!rec) return { success: false, error: "User tidak ditemukan" };
      if (rec.balance < amt) return { success: false, error: "Saldo user tidak cukup" };
      rec.balance -= amt;
      await redisSaveUser(rec);
      await pushLedgerEvent(userId, {
        at: new Date().toISOString(),
        type: "debit",
        amount: amt,
        balanceAfter: rec.balance,
        reason,
      });
      return { success: true, balance: rec.balance };
    }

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
          tx.update(ref, { balance: next, updatedAt: FieldValue.serverTimestamp() });
          return next;
        });
        await pushLedgerEvent(userId, {
          at: new Date().toISOString(),
          type: "debit",
          amount: amt,
          balanceAfter: balance,
          reason,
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
    await pushLedgerEvent(userId, {
      at: new Date().toISOString(),
      type: "debit",
      amount: amt,
      balanceAfter: rec.balance,
      reason,
    });
    return { success: true, balance: rec.balance };
  });
}

export async function setUserStatus(userId: string, status: "ACTIVE" | "SUSPENDED" | "BANNED") {
  if (hasRedis()) {
    const rec = await redisGetUser(userId);
    if (!rec) return null;
    rec.status = status;
    await redisSaveUser(rec);
    return toPublic(rec);
  }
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

export async function resetUserPassword(
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const pw = String(newPassword || "");
  if (pw.length < 4) return { success: false, error: "Password min 4 karakter" };
  const ph = hash(pw);

  if (hasRedis()) {
    const rec = await redisGetUser(userId);
    if (!rec) return { success: false, error: "User tidak ditemukan" };
    rec.passwordHash = ph;
    await redisSaveUser(rec);
    // revoke in-memory sessions for this user
    for (const [tok, uid] of sessions()) {
      if (uid === userId) sessions().delete(tok);
    }
    return { success: true };
  }
  const db = getDb();
  if (db) {
    const ref = db.collection(col.users).doc(userId);
    const snap = await ref.get();
    if (!snap.exists) return { success: false, error: "User tidak ditemukan" };
    await ref.update({ passwordHash: ph, updatedAt: FieldValue.serverTimestamp() });
    return { success: true };
  }
  const rec = usersMap().get(userId);
  if (!rec) return { success: false, error: "User tidak ditemukan" };
  rec.passwordHash = ph;
  usersMap().set(userId, rec);
  return { success: true };
}

export async function setUserRole(userId: string, role: string): Promise<PublicUser | null> {
  const r = String(role || "user").toLowerCase();
  if (!["user", "support", "finance", "admin"].includes(r)) return null;

  if (hasRedis()) {
    const rec = await redisGetUser(userId);
    if (!rec) return null;
    rec.role = r;
    await redisSaveUser(rec);
    return toPublic(rec);
  }
  const db = getDb();
  if (db) {
    await db.collection(col.users).doc(userId).update({
      role: r,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return getUserPublic(userId);
  }
  const rec = usersMap().get(userId);
  if (!rec) return null;
  rec.role = r;
  usersMap().set(userId, rec);
  return toPublic(rec);
}

export async function deleteUser(
  userId: string
): Promise<{ success: boolean; error?: string }> {
  if (hasRedis()) {
    const r = getRedis()!;
    const rec = await redisGetUser(userId);
    if (!rec) return { success: false, error: "User tidak ditemukan" };
    await r.del(RK.user(userId));
    await r.srem(RK.index, userId);
    for (const [tok, uid] of sessions()) {
      if (uid === userId) sessions().delete(tok);
    }
    return { success: true };
  }
  const db = getDb();
  if (db) {
    const ref = db.collection(col.users).doc(userId);
    const snap = await ref.get();
    if (!snap.exists) return { success: false, error: "User tidak ditemukan" };
    await ref.delete();
    return { success: true };
  }
  if (!usersMap().has(userId)) return { success: false, error: "User tidak ditemukan" };
  usersMap().delete(userId);
  return { success: true };
}

export function isPermanentStore() {
  return hasRedis() || (hasFirebase() && Boolean(getDb()));
}
