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

/** Get user from memory or rebuild from JWT claims (survives cold start) */
export function getOrHydrateUser(payload) {
  if (!payload?.sub) return null;
  let user = db().users.get(payload.sub);
  if (user) return user;

  // hydrate minimal user from token
  user = {
    id: payload.sub,
    email: payload.email || `${payload.sub}@unknown.local`,
    name: payload.name || "",
    role: payload.role || "user",
    status: "active",
    balance: Number(payload.balance) || 0,
    created_at: new Date().toISOString(),
    password_hash: null,
    hydrated: true,
  };
  db().users.set(user.id, user);
  return user;
}

export function syncUser(user) {
  db().users.set(user.id, user);
  return user;
}
