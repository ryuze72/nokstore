/**
 * User support reports — Redis preferred; fail loudly if Redis is configured but write fails.
 */
import { getRedis, hasRedis } from "./redis";

export type UserReport = {
  id: string;
  userId: string;
  username: string;
  passwordNote: string;
  whatsapp: string;
  message: string;
  balance: number;
  createdAt: string;
  status: "OPEN" | "DONE";
};

const KEY = "reports:list";
const MAX = 200;

declare global {
  // eslint-disable-next-line no-var
  var __nok_reports: UserReport[] | undefined;
}

function mem(): UserReport[] {
  if (!globalThis.__nok_reports) globalThis.__nok_reports = [];
  return globalThis.__nok_reports;
}

function rid() {
  return `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Upstash sering mengembalikan object yang sudah di-JSON-parse, bukan string mentah. */
function parseReport(s: unknown): UserReport | null {
  try {
    if (s == null) return null;
    if (typeof s === "object") {
      const o = s as UserReport;
      if (o && typeof o.id === "string") return o;
      return null;
    }
    if (typeof s === "string") {
      const o = JSON.parse(s) as UserReport;
      if (o && typeof o.id === "string") return o;
    }
    return null;
  } catch {
    return null;
  }
}

export async function listReports(limit = 100): Promise<UserReport[]> {
  const n = Math.min(MAX, Math.max(1, limit));
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = (await r.lrange(KEY, 0, n - 1)) as unknown[];
      return (raw || []).map(parseReport).filter(Boolean) as UserReport[];
    } catch (e) {
      console.error("[reports.list]", e);
      throw new Error("Gagal baca laporan dari Redis");
    }
  }
  return mem().slice(0, n);
}

export async function createReport(input: {
  userId: string;
  username: string;
  passwordNote?: string;
  whatsapp: string;
  message?: string;
  balance?: number;
}): Promise<UserReport> {
  const whatsapp = String(input.whatsapp || "").replace(/\s+/g, "").trim();
  if (!whatsapp || whatsapp.length < 8) {
    throw new Error("Nomor WhatsApp wajib diisi (min 8 digit)");
  }
  if (!/^\+?\d{8,15}$/.test(whatsapp)) {
    throw new Error("Format WhatsApp tidak valid. Contoh: 62812xxxxxxx");
  }

  const item: UserReport = {
    id: rid(),
    userId: String(input.userId || "").slice(0, 80),
    username: String(input.username || "").slice(0, 80),
    passwordNote: String(input.passwordNote || "").slice(0, 128),
    whatsapp,
    message: String(input.message || "").trim().slice(0, 500),
    balance: Number(input.balance || 0),
    createdAt: new Date().toISOString(),
    status: "OPEN",
  };

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      // Simpan sebagai string JSON eksplisit agar konsisten di semua client Redis
      await r.lpush(KEY, JSON.stringify(item));
      await r.ltrim(KEY, 0, MAX - 1);
      return item;
    } catch (e) {
      console.error("[reports.create redis]", e);
      throw new Error("Gagal simpan laporan (Redis). Cek UPSTASH_REDIS env.");
    }
  }

  const arr = mem();
  arr.unshift(item);
  if (arr.length > MAX) arr.length = MAX;
  return item;
}

export async function setReportStatus(
  id: string,
  status: "OPEN" | "DONE"
): Promise<boolean> {
  const list = await listReports(MAX);
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) return false;
  list[idx] = { ...list[idx], status };

  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.del(KEY);
      if (list.length) {
        await r.rpush(KEY, ...list.map((x) => JSON.stringify(x)).reverse());
      }
      return true;
    } catch (e) {
      console.error("[reports.status]", e);
      throw new Error("Gagal update status laporan");
    }
  }

  globalThis.__nok_reports = list;
  return true;
}
