import { prisma, hasDatabase } from "./db";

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
  if (hasDatabase()) {
    try {
      await prisma.auditLog.create({
        data: {
          actor: opts.actor,
          action: opts.action,
          target: opts.target,
          before: opts.before as object | undefined,
          after: opts.after as object | undefined,
          ip: opts.ip,
        },
      });
      return;
    } catch (e) {
      console.error("[audit]", e);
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
  if (hasDatabase()) {
    try {
      return await prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: limit,
      });
    } catch {
      /* fallthrough */
    }
  }
  return mem().slice(0, limit);
}
