/**
 * User accounts + session (in-memory).
 * Bootstrap dari env STORE_USERS jika ada.
 */

import { createHash, randomBytes } from "crypto";

export type UserRecord = {
  id: string;
  username: string;
  passwordHash: string;
  balance: number;
  role: "user" | "admin";
  createdAt: number;
};

export type PublicUser = {
  id: string;
  username: string;
  balance: number;
  role: "user" | "admin";
};

declare global {
  // eslint-disable-next-line no-var
  var __nok_users: Map<string, UserRecord> | undefined;
  // eslint-disable-next-line no-var
  var __nok_sessions: Map<string, string> | undefined;
  // eslint-disable-next-line no-var
  var __nok_pending_dep: Map<string, { userId: string; amount: number }> | undefined;
  // eslint-disable-next-line no-var
  var __nok_credited_trx: Set<string> | undefined;
}

function usersMap(): Map<string, UserRecord> {
  if (!globalThis.__nok_users) {
    globalThis.__nok_users = new Map();
    bootstrap();
  }
  return globalThis.__nok_users;
}

function sessions(): Map<string, string> {
  if (!globalThis.__nok_sessions) globalThis.__nok_sessions = new Map();
  return globalThis.__nok_sessions;
}

export function pendingDeps(): Map<string, { userId: string; amount: number }> {
  if (!globalThis.__nok_pending_dep) globalThis.__nok_pending_dep = new Map();
  return globalThis.__nok_pending_dep;
}

function creditedTrx(): Set<string> {
  if (!globalThis.__nok_credited_trx) globalThis.__nok_credited_trx = new Set();
  return globalThis.__nok_credited_trx;
}

function hash(pw: string): string {
  return createHash("sha256").update(`nok:${pw}`).digest("hex");
}

function bootstrap() {
  const raw = process.env.STORE_USERS;
  if (!raw) return;
  try {
    const list = JSON.parse(raw) as {
      username: string;
      password: string;
      balance?: number;
      role?: "user" | "admin";
    }[];
    for (const u of list) {
      if (!u.username || !u.password) continue;
      const id = `u_${u.username.toLowerCase()}`;
      usersMap().set(id, {
        id,
        username: u.username.toLowerCase(),
        passwordHash: hash(u.password),
        balance: Math.max(0, Number(u.balance || 0)),
        role: u.role === "admin" ? "admin" : "user",
        createdAt: Date.now(),
      });
    }
  } catch {
    /* ignore */
  }
}

function toPublic(u: UserRecord): PublicUser {
  return {
    id: u.id,
    username: u.username,
    balance: u.balance,
    role: u.role,
  };
}

export function register(
  username: string,
  password: string
): { success: true; user: PublicUser; token: string } | { success: false; error: string } {
  const name = String(username || "").trim().toLowerCase();
  const pw = String(password || "");
  if (name.length < 3) return { success: false, error: "Username min 3 karakter" };
  if (pw.length < 4) return { success: false, error: "Password min 4 karakter" };
  if (!/^[a-z0-9_]+$/.test(name))
    return { success: false, error: "Username hanya huruf, angka, underscore" };

  const id = `u_${name}`;
  if (usersMap().has(id)) return { success: false, error: "Username sudah dipakai" };

  const rec: UserRecord = {
    id,
    username: name,
    passwordHash: hash(pw),
    balance: 0,
    role: "user",
    createdAt: Date.now(),
  };
  usersMap().set(id, rec);
  const token = createSession(id);
  return { success: true, user: toPublic(rec), token };
}

export function login(
  username: string,
  password: string
): { success: true; user: PublicUser; token: string } | { success: false; error: string } {
  const name = String(username || "").trim().toLowerCase();
  const id = `u_${name}`;
  const rec = usersMap().get(id);
  if (!rec || rec.passwordHash !== hash(password)) {
    return { success: false, error: "Username atau password salah" };
  }
  const token = createSession(id);
  return { success: true, user: toPublic(rec), token };
}

function createSession(userId: string): string {
  const token = randomBytes(24).toString("hex");
  sessions().set(token, userId);
  return token;
}

export function logout(token: string) {
  sessions().delete(token);
}

export function userFromToken(token?: string | null): PublicUser | null {
  if (!token) return null;
  const uid = sessions().get(token);
  if (!uid) return null;
  const rec = usersMap().get(uid);
  return rec ? toPublic(rec) : null;
}

export function getUser(id: string): UserRecord | null {
  return usersMap().get(id) || null;
}

export function listUsers(): PublicUser[] {
  return [...usersMap().values()]
    .map(toPublic)
    .sort((a, b) => a.username.localeCompare(b.username));
}

export function creditUser(
  userId: string,
  amount: number,
  trxKey?: string
): { success: boolean; balance?: number; error?: string; already?: boolean } {
  const rec = usersMap().get(userId);
  if (!rec) return { success: false, error: "User tidak ditemukan" };
  const amt = Math.round(Number(amount) || 0);
  if (amt === 0) return { success: false, error: "Nominal invalid" };

  if (trxKey) {
    const key = `${userId}:${trxKey}`;
    if (creditedTrx().has(key)) {
      return { success: true, balance: rec.balance, already: true };
    }
    creditedTrx().add(key);
  }

  rec.balance = Math.max(0, rec.balance + amt);
  usersMap().set(userId, rec);
  return { success: true, balance: rec.balance, already: false };
}

export function debitUser(
  userId: string,
  amount: number
): { success: boolean; balance?: number; error?: string } {
  const rec = usersMap().get(userId);
  if (!rec) return { success: false, error: "User tidak ditemukan" };
  const amt = Math.round(Number(amount) || 0);
  if (amt <= 0) return { success: false, error: "Nominal invalid" };
  if (rec.balance < amt)
    return { success: false, error: "Saldo user tidak cukup" };
  rec.balance -= amt;
  usersMap().set(userId, rec);
  return { success: true, balance: rec.balance };
}

export function bindDeposit(trxId: string, userId: string, amount: number) {
  pendingDeps().set(trxId, { userId, amount: Math.round(amount) });
}

export function claimDeposit(
  trxId: string
): { userId: string; amount: number } | null {
  const p = pendingDeps().get(trxId);
  if (!p) return null;
  // keep binding until credited; don't delete here — creditUser uses trx key
  return p;
}

export function peekDeposit(trxId: string) {
  return pendingDeps().get(trxId) || null;
}
