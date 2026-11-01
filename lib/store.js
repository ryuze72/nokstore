// In-memory store for MVP (single-region warm instances).
// Production: ganti ke Firestore/Postgres.

const g = globalThis;

if (!g.__nokstore) {
  g.__nokstore = {
    users: new Map(),
    orders: new Map(),
    ledger: new Map(),
    topups: new Map(),
    seq: 1,
  };
}

export function db() {
  return g.__nokstore;
}

export function uid(prefix = "id") {
  const n = db().seq++;
  return `${prefix}_${Date.now().toString(36)}_${n}`;
}

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name || "",
    role: u.role || "user",
    status: u.status || "active",
    created_at: u.created_at,
  };
}
