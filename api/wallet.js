import { db, uid, getOrHydrateUser, syncUser } from "../lib/store.js";
import { verifyToken, getBearer, issueUserToken } from "../lib/auth.js";
import { ok, err, readBody, handleOptions } from "../lib/http.js";

function requireUser(req, res) {
  const payload = verifyToken(getBearer(req));
  if (!payload) {
    err(res, 401, "Unauthorized — silakan login/daftar ulang");
    return null;
  }
  const user = getOrHydrateUser(payload);
  if (!user || user.status === "blocked") {
    err(res, 401, "Unauthorized");
    return null;
  }
  return user;
}

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;
  const url = new URL(req.url, "http://x");
  const action = url.searchParams.get("action") || "balance";

  const user = requireUser(req, res);
  if (!user) return;

  if (req.method === "GET" && action === "balance") {
    return ok(res, { balance: user.balance || 0, token: issueUserToken(user) });
  }

  if (req.method === "GET" && action === "ledger") {
    const items = [...db().ledger.values()]
      .filter((l) => l.user_id === user.id)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .slice(0, 50);
    return ok(res, { items });
  }

  if (req.method === "POST" && action === "topup") {
    const body = await readBody(req);
    const amount = Number(body.amount) || 0;
    if (amount < 10000) return err(res, 400, "Minimum top-up Rp 10.000");
    if (amount > 2000000) return err(res, 400, "Maksimum top-up demo Rp 2.000.000");

    user.balance = (user.balance || 0) + amount;
    syncUser(user);
    const topupId = uid("top");
    db().topups.set(topupId, {
      id: topupId,
      user_id: user.id,
      amount,
      status: "paid_demo",
      created_at: new Date().toISOString(),
    });
    db().ledger.set(uid("led"), {
      id: uid("led"),
      user_id: user.id,
      type: "topup",
      amount,
      balance_after: user.balance,
      ref_id: topupId,
      note: "Top-up demo (simulasi PG)",
      created_at: new Date().toISOString(),
    });
    return ok(res, { balance: user.balance, topup_id: topupId, token: issueUserToken(user) });
  }

  return err(res, 404, "Not found");
}
