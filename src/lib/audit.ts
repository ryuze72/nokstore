import { FieldValue } from "firebase-admin/firestore";
import { col, getDb, hasFirebase } from "./firebase";
import { getRedis, hasRedis } from "./redis";

const AUDIT_KEY = "admin:audit:devices";
const AUDIT_MAX = 2000;

export type AuditEntry = {
  id: string;
  actor: string;
  action: string;
  target?: string;
  ip?: string;
  userAgent?: string;
  device?: string;
  createdAt: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __audit_mem: AuditEntry[] | undefined;
}

function mem() {
  if (!globalThis.__audit_mem) globalThis.__audit_mem = [];
  return globalThis.__audit_mem;
}

function parseDevice(ua: string): string {
  const s = ua || "";
  if (/iPhone|iPad|iPod/i.test(s)) return "iOS";
  if (/Android/i.test(s)) return "Android";
  if (/Windows/i.test(s)) return "Windows";
  if (/Mac OS/i.test(s)) return "Mac";
  if (/Linux/i.test(s)) return "Linux";
  return "Unknown";
}

export async function writeAudit(opts: {
  actor: string;
  action: string;
  target?: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
  userAgent?: string;
}) {
  const entry: AuditEntry = {
    id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    actor: opts.actor,
    action: opts.action,
    target: opts.target,
    ip: opts.ip,
    userAgent: opts.userAgent,
    device: parseDevice(opts.userAgent || ""),
    createdAt: new Date().toISOString(),
  };

  // Redis append-only — tidak ada operasi hapus
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      await r.lpush(AUDIT_KEY, JSON.stringify(entry));
      await r.ltrim(AUDIT_KEY, 0, AUDIT_MAX - 1);
    } catch (e) {
      console.error("[audit redis]", e);
    }
  }

  const db = getDb();
  if (db) {
    try {
      await db.collection(col.audit).add({
        actor: opts.actor,
        action: opts.action,
        target: opts.target || null,
        before: opts.before ?? null,
        after: opts.after ?? null,
        ip: opts.ip || null,
        userAgent: opts.userAgent || null,
        device: entry.device,
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (e) {
      console.error("[audit firebase]", e);
    }
  }

  mem().unshift(entry);
  if (mem().length > 500) mem().length = 500;
}

export async function listAudit(limit = 100): Promise<AuditEntry[]> {
  if (hasRedis()) {
    try {
      const r = getRedis()!;
      const raw = await r.lrange(AUDIT_KEY, 0, Math.max(0, limit - 1));
      const rows: AuditEntry[] = [];
      for (const item of raw || []) {
        try {
          const o = typeof item === "string" ? JSON.parse(item) : item;
          if (o && o.id) rows.push(o as AuditEntry);
        } catch { /* skip */ }
      }
      if (rows.length) return rows;
    } catch (e) {
      console.error("[listAudit redis]", e);
    }
  }

  const db = getDb();
  if (db) {
    try {
      const snap = await db
        .collection(col.audit)
        .orderBy("createdAt", "desc")
        .limit(limit)
        .get();
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actor: String(data.actor || ""),
          action: String(data.action || ""),
          target: data.target || undefined,
          ip: data.ip || undefined,
          userAgent: data.userAgent || undefined,
          device: data.device || parseDevice(data.userAgent || ""),
          createdAt: data.createdAt?.toDate?.()?.toISOString?.() || "",
        };
      });
    } catch (e) {
      console.error("[listAudit]", e);
    }
  }

  void hasFirebase;
  return mem().slice(0, limit);
}
