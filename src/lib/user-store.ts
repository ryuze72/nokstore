/**
 * Permanent user store (Prisma) with in-memory fallback when DATABASE_URL absent.
 * Balance updates are serialized per-user to avoid race conditions.
 */
import { createHash, randomBytes } from "node:crypto";
import { prisma, hasDatabase } from "./db";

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
  createdAt?: Date | number;
}): PublicUser {
  return {
    id: u.id,
    username: u.username,
    balance: u.balance,
    role: u.role,
    status: u.status || "ACTIVE",
    createdAt:
      u.createdAt instanceof Date
        ? u.createdAt.toISOString()
        : u.createdAt
          ? new Date(u.createdAt).toISOString()
          : undefined,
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

  if (hasDatabase()) {
    try {
      const exists = await prisma.user.findUnique({ where: { username: name } });
      if (exists) return { success: false, error: "Username sudah dipakai" };
      const user = await prisma.user.create({
        data: {
          username: name,
          passwordHash: hash(pw),
          balance: 0,
          role: "user",
        },
      });
      const token = createSession(user.id);
      return { success: true, user: toPublic(user), token };
    } catch (e) {
      console.error("[register]", e);
      return { success: false, error: "Gagal daftar (database)" };
    }
  }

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

  if (hasDatabase()) {
    try {
      const user = await prisma.user.findUnique({ where: { username: name } });
      if (!user || user.passwordHash !== hash(password))
        return { success: false, error: "Username atau password salah" };
      if (user.status === "BANNED" || user.status === "SUSPENDED")
        return { success: false, error: "Akun ditangguhkan" };
      return { success: true, user: toPublic(user), token: createSession(user.id) };
    } catch (e) {
      console.error("[login]", e);
      return { success: false, error: "Gagal login (database)" };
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
  if (hasDatabase()) {
    try {
      const u = await prisma.user.findUnique({ where: { id } });
      return u ? toPublic(u) : null;
    } catch {
      return null;
    }
  }
  const rec = usersMap().get(id);
  return rec ? toPublic(rec) : null;
}

export async function listUsers(): Promise<PublicUser[]> {
  if (hasDatabase()) {
    try {
      const list = await prisma.user.findMany({ orderBy: { createdAt: "desc" } });
      return list.map(toPublic);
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
  adminId?: string
): Promise<{ success: boolean; balance?: number; error?: string; already?: boolean }> {
  const amt = Math.round(Number(amount) || 0);
  if (amt === 0) return { success: false, error: "Nominal invalid" };

  return withUserLock(userId, async () => {
    if (hasDatabase()) {
      try {
        if (refId) {
          const exists = await prisma.ledgerEntry.findFirst({
            where: { userId, reason, refId },
          });
          if (exists)
            return { success: true, balance: (await prisma.user.findUnique({ where: { id: userId } }))?.balance, already: true };
        }
        const result = await prisma.$transaction(async (tx) => {
          const u = await tx.user.findUnique({ where: { id: userId } });
          if (!u) throw new Error("User tidak ditemukan");
          const balance = u.balance + amt;
          await tx.user.update({ where: { id: userId }, data: { balance } });
          await tx.ledgerEntry.create({
            data: {
              userId,
              delta: amt,
              balance,
              reason,
              refId: refId || null,
              adminId: adminId || null,
            },
          });
          return balance;
        });
        return { success: true, balance: result, already: false };
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Gagal kredit";
        if (/unique/i.test(msg))
          return { success: true, already: true };
        return { success: false, error: msg };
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
    if (hasDatabase()) {
      try {
        const result = await prisma.$transaction(async (tx) => {
          const u = await tx.user.findUnique({ where: { id: userId } });
          if (!u) throw new Error("User tidak ditemukan");
          if (u.balance < amt) throw new Error("Saldo user tidak cukup");
          const balance = u.balance - amt;
          await tx.user.update({ where: { id: userId }, data: { balance } });
          await tx.ledgerEntry.create({
            data: { userId, delta: -amt, balance, reason },
          });
          return balance;
        });
        return { success: true, balance: result };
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
  if (hasDatabase()) {
    await prisma.user.update({ where: { id: userId }, data: { status } });
    return getUserPublic(userId);
  }
  const rec = usersMap().get(userId);
  if (!rec) return null;
  rec.status = status;
  usersMap().set(userId, rec);
  return toPublic(rec);
}
