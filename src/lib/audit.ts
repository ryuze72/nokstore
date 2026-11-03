import { FieldValue } from "firebase-admin/firestore";
import { col, getDb, hasFirebase } from "./firebase";

declare global {
  // eslint-disable-next-line no-var
  var __audit_mem: Array<{
    id: string;
    actor: string;
    action: string;
    target?: string;
    before?: unknown;
    after?: unknown;
    ip?: string;
    createdAt: string;
  }> | undefined;
}

function mem() {
  if (!globalThis.__audit_mem) globalThis.__audit_mem = [];
  return globalThis.__audit_mem;
}

export async function writeAudit(opts: {
  actor: string;
  action: string;
  target?: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
}) {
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
        createdAt: FieldValue.serverTimestamp(),
      });
      return;
    } catch (e) {
      console.error("[audit firebase]", e);
    }
  }
  mem().unshift({
    id: `a_${Date.now()}`,
    actor: opts.actor,
    action: opts.action,
    target: opts.target,
    before: opts.before,
    after: opts.after,
    ip: opts.ip,
    createdAt: new Date().toISOString(),
  });
  if (mem().length > 500) mem().length = 500;
}

export async function listAudit(limit = 50) {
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
          actor: data.actor,
          action: data.action,
          target: data.target,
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
