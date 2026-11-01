import { db, uid, publicUser, getOrHydrateUser, syncUser } from "../lib/store.js";
import { hashPassword, verifyPassword, verifyToken, getBearer, issueUserToken } from "../lib/auth.js";
import { ok, err, readBody, handleOptions } from "../lib/http.js";

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;

  const url = new URL(req.url, "http://x");
  const action = url.searchParams.get("action") || "";

  if (req.method === "POST" && action === "register") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    if (!email || !password) return err(res, 400, "Email dan password wajib");
    if (password.length < 8) return err(res, 400, "Password minimal 8 karakter");

    for (const u of db().users.values()) {
      if (u.email === email && u.password_hash) {
        return err(res, 409, "Email sudah terdaftar di instance ini. Login atau daftar email lain.");
      }
    }

    const user = {
      id: uid("usr"),
      email,
      name,
      password_hash: hashPassword(password),
      role: email.endsWith("@admin.local") ? "admin" : "user",
      status: "active",
      balance: 5000,
      created_at: new Date().toISOString(),
    };
    syncUser(user);
    db().ledger.set(uid("led"), {
      id: uid("led"),
      user_id: user.id,
      type: "bonus",
      amount: 5000,
      balance_after: 5000,
      note: "Bonus daftar MVP",
      created_at: new Date().toISOString(),
    });

    const token = issueUserToken(user);
    return ok(res, { token, user: publicUser(user), balance: user.balance });
  }

  if (req.method === "POST" && action === "login") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    let found = null;
    for (const u of db().users.values()) {
      if (u.email === email && u.password_hash) {
        found = u;
        break;
      }
    }
    if (!found || !verifyPassword(password, found.password_hash)) {
      return err(
        res,
        401,
        "Login gagal. Di MVP, data akun bisa hilang saat server restart — silakan DAFTAR ulang (email boleh sama setelah restart)."
      );
    }
    if (found.status === "blocked") return err(res, 403, "Akun diblokir");
    const token = issueUserToken(found);
    return ok(res, { token, user: publicUser(found), balance: found.balance });
  }

  if (req.method === "GET" && action === "me") {
    const payload = verifyToken(getBearer(req));
    if (!payload) return err(res, 401, "Unauthorized — token invalid/expired. Daftar atau login lagi.");
    const user = getOrHydrateUser(payload);
    if (!user || user.status === "blocked") return err(res, 401, "Unauthorized");
    // re-issue token so balance in JWT stays fresh
    const token = issueUserToken(user);
    return ok(res, { token, user: publicUser(user), balance: user.balance });
  }

  return err(res, 404, "Not found");
}
