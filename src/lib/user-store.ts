/**
 * Permanent user store — password polas + session Redis (Vercel-safe).
 */
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { FieldValue } from "firebase-admin/firestore";
import { col, getDb, getFirebaseInitError, hasFirebase } from "./firebase";
import { getRedis, hasRedis } from "./redis";
import {
  createUserSession,
  destroyUserSession,
  resolveUserIdFromToken,
} from "./session";

export type PublicUser = {
  id: string;
  username: string;
  balance: number;
  role: string;
  status: string;
  createdAt?: string;
  password?: string;
  whatsapp?: string;
  phone?: string;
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
  password: string;
  balance: number;
  role: string;
  status: string;
  createdAt: number;
  whatsapp?: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __perm_users: Map<string, StoredUser> | undefined;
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

function legacyHash(pw: string) {
  return createHash("sha256").update(`nok:${pw}`).digest("hex");
}
function isBcryptHash(s: string) {
  return /^\$2[aby]\$\d{2}\$/.test(s);
}
async function hashUserPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 10);
}
async function passOk(stored: string, input: string): Promise<boolean> {
  if (!stored) return false;
  if (isBcryptHash(stored)) {
    try {
      return await bcrypt.compare(input, stored);
    } catch {
      return false;
    }
  }
  if (stored === input) return true;
  return stored === legacyHash(input);
}

async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const map = locks();
  const prev = map.get(userId) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  map.set(userId, prev.then(() => gate));
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function toPublic(
  u: {
    id: string;
    username: string;
    balance: number;
    role: string;
    status?: string;
    createdAt?: number | string;
    password?: string;
    whatsapp?: string;
  },
  withPassword = false
): PublicUser {
  const wa = u.whatsapp ? String(u.whatsapp).replace(/\D/g, "") : "";
  const base: PublicUser = {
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
    whatsapp: wa || undefined,
    phone: wa || undefined,
  };
  if (withPassword) base.password = String(u.password || "");
  return base;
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
      const raw = (await r.lrange(RK.events(userId), 0, limit - 1)) as unknown[];
      return (raw || [])
        .map((s) => {
          try {
            if (s == null) return null;
            if (typeof s === "object") {
              const obj = s as LedgerEntry;
              return obj && typeof obj.amount === "number" ? obj : null;
            }
            if (typeof s === "string") {
              return JSON.parse(s) as LedgerEntry;
            }
            return null;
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
    password: data.password || data.passwordHash || "",
    balance: Number(data.balance || 0),
    role: data.role || "user",
    status: data.status || "ACTIVE",
    createdAt: Number(data.createdAt || Date.now()),
    whatsapp: data.whatsapp || data.phone || "",
  };
}

async function redisSaveUser(u: StoredUser) {
  const r = getRedis();
  if (!r) return;
  await r.hset(RK.user(u.id), {
    username: u.username,
    password: u.password,
    passwordHash: "",
    balance: String(u.balance),
    role: u.role,
    status: u.status,
    createdAt: String(u.createdAt),
    whatsapp: String(u.whatsapp || ""),
    phone: String(u.whatsapp || ""),
  });
  await r.sadd(RK.index, u.id);
}

/** Update ONLY non-balance fields so concurrent balance credits/debits are never clobbered. */
async function redisPatchUser(id: string, fields: Record<string, string>) {
  const r = getRedis();
  if (!r) return;
  await r.hset(RK.user(id), fields);
}

async function createSession(userId: string) {
  return createUserSession(userId);
}

export async function logout(token: string) {
  await destroyUserSession(token);
}

export async function userFromToken(token?: string | null): Promise<PublicUser | null> {
  if (!token) return null;
  const uid = await resolveUserIdFromToken(token);
  if (!uid) return null;
  const user = await getUserPublic(uid);
  if (!user) return null;
  if (user.status === "BANNED" || user.status === "SUSPENDED") return null;
  return user;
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
  const hashedPw = await hashUserPassword(pw);

  if (hasRedis()) {
    try {
      if (await redisGetUser(id)) return { success: false, error: "Username sudah dipakai" };
      const rec: StoredUser = {
        id,
        username: name,
        password: hashedPw,
        balance: 0,
        role: "user",
        status: "ACTIVE",
        createdAt: Date.now(),
      };
      await redisSaveUser(rec);
      return { success: true, user: toPublic(rec), token: await createSession(id) };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Gagal daftar (Redis)" };
    }
  }

  const db = getDb();
  if (hasFirebase() && db) {
    try {
      const ref = db.collection(col.users).doc(name);
      if ((await ref.get()).exists) return { success: false, error: "Username sudah dipakai" };
      await ref.set({
        username: name,
        password: hashedPw,
        balance: 0,
        role: "user",
        status: "ACTIVE",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        success: true,
        user: toPublic({
          id: name,
          username: name,
          balance: 0,
          role: "user",
          status: "ACTIVE",
          createdAt: Date.now(),
        }),
        token: await createSession(name),
      };
    } catch (e) {
      return {
        success: false,
        error: getFirebaseInitError() || (e instanceof Error ? e.message : "Gagal daftar Firebase"),
      };
    }
  }

  if (hasFirebase() && !db) {
    return {
      success: false,
      error: getFirebaseInitError() || "Firebase belum siap. Set UPSTASH_REDIS_REST_URL + TOKEN.",
    };
  }

  if (usersMap().has(id)) return { success: false, error: "Username sudah dipakai" };
  const rec: StoredUser = {
    id,
    username: name,
    password: hashedPw,
    balance: 0,
    role: "user",
    status: "ACTIVE",
    createdAt: Date.now(),
  };
  usersMap().set(id, rec);
  return { success: true, user: toPublic(rec), token: await createSession(id) };
}

export async function login(
  username: string,
  password: string
): Promise<{ success: true; user: PublicUser; token: string } | { success: false; error: string }> {
  const name = String(username || "").trim().toLowerCase();
  const pw = String(password || "");

  if (hasRedis()) {
    try {
      const rec = await redisGetUser(name);
      if (!rec || !(await passOk(rec.password, pw)))
        return { success: false, error: "Username atau password salah" };
      if (rec.status === "BANNED" || rec.status === "SUSPENDED")
        return { success: false, error: "Akun ditangguhkan" };
      if (!isBcryptHash(rec.password)) {
        rec.password = await hashUserPassword(pw);
        await redisPatchUser(rec.id, { password: rec.password, passwordHash: "" });
      }
      return { success: true, user: toPublic(rec), token: await createSession(rec.id) };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Gagal login (Redis)" };
    }
  }

  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(name).get();
      if (!doc.exists) return { success: false, error: "Username atau password salah" };
      const data = doc.data()!;
      const stored = String(data.password || data.passwordHash || "");
      if (!(await passOk(stored, pw))) return { success: false, error: "Username atau password salah" };
      if (data.status === "BANNED" || data.status === "SUSPENDED")
        return { success: false, error: "Akun ditangguhkan" };
      if (!isBcryptHash(stored)) {
        const nextHash = await hashUserPassword(pw);
        await doc.ref.update({ password: nextHash, passwordHash: FieldValue.delete() }).catch(() => {});
      }
      return {
        success: true,
        user: toPublic({
          id: doc.id,
          username: String(data.username),
          balance: Number(data.balance || 0),
          role: String(data.role || "user"),
          status: String(data.status || "ACTIVE"),
          createdAt: Date.now(),
          whatsapp: String(data.whatsapp || data.phone || ""),
        }),
        token: await createSession(doc.id),
      };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Gagal login Firebase" };
    }
  }

  const rec = usersMap().get(name);
  if (!rec || !(await passOk(rec.password, pw)))
    return { success: false, error: "Username atau password salah" };
  if (rec.status === "BANNED" || rec.status === "SUSPENDED")
    return { success: false, error: "Akun ditangguhkan" };
  if (!isBcryptHash(rec.password)) {
    rec.password = await hashUserPassword(pw);
    usersMap().set(name, rec);
  }
  return { success: true, user: toPublic(rec), token: await createSession(rec.id) };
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
        whatsapp: String(data.whatsapp || data.phone || ""),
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
      const ids = ((await r.smembers(RK.index)) as string[]) || [];
      if (!ids.length) return [];
      const out: PublicUser[] = [];
      // Parallel batches — sequential hgetall per user hung all admin menus
      const chunk = 25;
      for (let i = 0; i < ids.length; i += chunk) {
        const slice = ids.slice(i, i + chunk);
        const rows = await Promise.all(slice.map((id) => redisGetUser(id)));
        for (const u of rows) {
          if (u) out.push(toPublic(u, false));
        }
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
          return toPublic(
            {
              id: d.id,
              username: String(data.username),
              balance: Number(data.balance || 0),
              role: String(data.role || "user"),
              status: String(data.status || "ACTIVE"),
              whatsapp: String(data.whatsapp || data.phone || ""),
            },
            false
          );
        })
        .sort((a, b) => a.username.localeCompare(b.username));
    } catch {
      return [];
    }
  }
  return [...usersMap().values()]
    .map((u) => toPublic(u, false))
    .sort((a, b) => a.username.localeCompare(b.username));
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
        const rec = await redisGetUser(userId);
        if (!rec) return { success: false, error: "User tidak ditemukan" };
        if (refId) {
          const ledKey = RK.ledger(`${userId}:${reason}:${refId}`);
          // Atomic NX lock prevents duplicate credit across concurrent serverless instances
          const acquired = await r.set(ledKey, "1", { nx: true });
          if (!acquired) {
            const u = await redisGetUser(userId);
            return { success: true, balance: u?.balance ?? 0, already: true };
          }
        }
        const nextBal = Math.max(0, Number(await r.hincrby(RK.user(userId), "balance", amt)));
        if (nextBal === 0 && amt < 0) {
          await r.hset(RK.user(userId), { balance: "0" });
        }
        await pushLedgerEvent(userId, {
          at: new Date().toISOString(),
          type: "credit",
          amount: amt,
          balanceAfter: nextBal,
          reason,
          ref: refId,
        });
        return { success: true, balance: nextBal, already: false };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e.message : "Gagal kredit" };
      }
    }
    const db = getDb();
    if (db) {
      try {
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
      const lk = `${userId}:${reason}:${refId}`;
      if (credited().has(lk)) {
        return { success: true, balance: rec.balance, already: true };
      }
      credited().add(lk);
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

const DEBIT_LUA = `
local exists = redis.call('HEXISTS', KEYS[1], 'username')
if exists == 0 then return -2 end
local bal = tonumber(redis.call('HGET', KEYS[1], 'balance') or '0')
local amt = tonumber(ARGV[1])
if bal < amt then return -1 end
local nextBal = bal - amt
redis.call('HSET', KEYS[1], 'balance', tostring(nextBal))
return nextBal
`;

export async function debitUser(
  userId: string,
  amount: number,
  reason = "order"
): Promise<{ success: boolean; balance?: number; error?: string }> {
  const amt = Math.round(Number(amount) || 0);
  if (amt <= 0) return { success: false, error: "Nominal invalid" };
  return withUserLock(userId, async () => {
    if (hasRedis()) {
      const r = getRedis()!;
      const res = Number(await r.eval(DEBIT_LUA, [RK.user(userId)], [String(amt)]));
      if (res === -2) return { success: false, error: "User tidak ditemukan" };
      if (res === -1) return { success: false, error: "Saldo user tidak cukup" };
      await pushLedgerEvent(userId, {
        at: new Date().toISOString(),
        type: "debit",
        amount: amt,
        balanceAfter: res,
        reason,
      });
      return { success: true, balance: res };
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

/** Simpan nomor WhatsApp user (untuk admin hubungi user). */
export async function updateUserWhatsApp(
  userId: string,
  whatsapp: string
): Promise<{ success: boolean; user?: PublicUser; error?: string }> {
  const wa = String(whatsapp || "").replace(/\D/g, "");
  if (wa.length < 10 || wa.length > 15) {
    return { success: false, error: "Nomor WhatsApp tidak valid" };
  }
  let norm = wa;
  if (norm.startsWith("0")) norm = "62" + norm.slice(1);
  if (!norm.startsWith("62")) norm = "62" + norm;

  if (hasRedis()) {
    const rec = await redisGetUser(userId);
    if (!rec) return { success: false, error: "User tidak ditemukan" };
    rec.whatsapp = norm;
    await redisPatchUser(userId, { whatsapp: norm, phone: norm });
    return { success: true, user: toPublic(rec) };
  }
  const db = getDb();
  if (db) {
    try {
      await db.collection(col.users).doc(userId).update({
        whatsapp: norm,
        phone: norm,
        updatedAt: FieldValue.serverTimestamp(),
      });
      const u = await getUserPublic(userId);
      return u
        ? { success: true, user: { ...u, whatsapp: norm, phone: norm } }
        : { success: false, error: "User tidak ditemukan" };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Gagal simpan WA" };
    }
  }
  const rec = usersMap().get(userId);
  if (!rec) return { success: false, error: "User tidak ditemukan" };
  rec.whatsapp = norm;
  usersMap().set(userId, rec);
  return { success: true, user: toPublic(rec) };
}

export async function setUserStatus(userId: string, status: "ACTIVE" | "SUSPENDED" | "BANNED") {
  if (hasRedis()) {
    const rec = await redisGetUser(userId);
    if (!rec) return null;
    rec.status = status;
    await redisPatchUser(userId, { status });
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
  const hashedPw = await hashUserPassword(pw);
  if (hasRedis()) {
    const rec = await redisGetUser(userId);
    if (!rec) return { success: false, error: "User tidak ditemukan" };
    rec.password = hashedPw;
    await redisPatchUser(userId, { password: hashedPw, passwordHash: "" });
    return { success: true };
  }
  const db = getDb();
  if (db) {
    try {
      await db.collection(col.users).doc(userId).update({
        password: hashedPw,
        passwordHash: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { success: true };
    } catch {
      return { success: false, error: "Gagal reset password" };
    }
  }
  const rec = usersMap().get(userId);
  if (!rec) return { success: false, error: "User tidak ditemukan" };
  rec.password = hashedPw;
  usersMap().set(userId, rec);
  return { success: true };
}

export async function getUserPassword(userId: string): Promise<string> {
  if (hasRedis()) {
    const rec = await redisGetUser(userId);
    return rec?.password || "";
  }
  const db = getDb();
  if (db) {
    try {
      const doc = await db.collection(col.users).doc(userId).get();
      return String(doc.data()?.password || "");
    } catch {
      return "";
    }
  }
  return usersMap().get(userId)?.password || "";
}
