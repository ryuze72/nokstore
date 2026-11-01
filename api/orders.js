import { db, uid, getOrHydrateUser, syncUser } from "../lib/store.js";
import { verifyToken, getBearer, issueUserToken } from "../lib/auth.js";
import { nokosFetch, sellPrice } from "../lib/nokos.js";
import { ok, err, readBody, handleOptions } from "../lib/http.js";

const MARKUP = Number(process.env.MARKUP_PCT || 25);
const MAX_ACTIVE = Number(process.env.MAX_ACTIVE_ORDERS || 3);
const TIMEOUT_MS = Number(process.env.ORDER_TIMEOUT_MS || 20 * 60 * 1000);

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

function activeCount(userId) {
  let n = 0;
  for (const o of db().orders.values()) {
    if (o.user_id === userId && ["pending", "waiting_otp"].includes(o.status)) n++;
  }
  return n;
}

function extractOtp(upstream) {
  if (!upstream) return null;
  if (typeof upstream.otp === "string") return upstream.otp;
  if (upstream.otp && typeof upstream.otp === "object") return upstream.otp.code || null;
  return null;
}

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;
  const url = new URL(req.url, "http://x");
  const action = url.searchParams.get("action") || "list";
  const user = requireUser(req, res);
  if (!user) return;

  if (req.method === "GET" && action === "list") {
    const items = [...db().orders.values()]
      .filter((o) => o.user_id === user.id)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .slice(0, 50);
    return ok(res, { items, token: issueUserToken(user) });
  }

  if (req.method === "GET" && action === "get") {
    const id = url.searchParams.get("id");
    const order = db().orders.get(id);
    if (!order || order.user_id !== user.id) return err(res, 404, "Order tidak ditemukan (mungkin hilang setelah restart server MVP)");

    if (
      ["pending", "waiting_otp"].includes(order.status) &&
      Date.now() - new Date(order.created_at).getTime() > TIMEOUT_MS
    ) {
      order.status = "expired";
      if (!order.refunded) {
        user.balance = (user.balance || 0) + order.price;
        order.refunded = true;
        syncUser(user);
        db().ledger.set(uid("led"), {
          id: uid("led"),
          user_id: user.id,
          type: "refund",
          amount: order.price,
          balance_after: user.balance,
          ref_id: order.id,
          note: "Auto-refund timeout",
          created_at: new Date().toISOString(),
        });
      }
      db().orders.set(order.id, order);
    }

    if (order.upstream_id && ["pending", "waiting_otp"].includes(order.status)) {
      try {
        const json = await nokosFetch(`/orders/${encodeURIComponent(order.upstream_id)}`);
        const up = json.data || json;
        order.number = up.number || order.number;
        order.upstream_status = up.status;
        const otp = extractOtp(up);
        if (otp) {
          order.otp = otp;
          order.status = "completed";
          order.completed_at = new Date().toISOString();
        } else if (up.status === "waiting_otp" || up.number) {
          order.status = "waiting_otp";
        } else if (up.status === "failed" || up.status === "cancelled") {
          order.status = up.status;
          if (!order.refunded) {
            user.balance = (user.balance || 0) + order.price;
            order.refunded = true;
            syncUser(user);
            db().ledger.set(uid("led"), {
              id: uid("led"),
              user_id: user.id,
              type: "refund",
              amount: order.price,
              balance_after: user.balance,
              ref_id: order.id,
              note: "Auto-refund provider failed",
              created_at: new Date().toISOString(),
            });
          }
        }
        db().orders.set(order.id, order);
      } catch {
        // keep local
      }
    }

    return ok(res, { order, balance: user.balance, token: issueUserToken(user) });
  }

  if (req.method === "POST" && action === "create") {
    const body = await readBody(req);
    const { service_id, provider, country_code, provider_id, quoted_provider_price } = body;
    if (!service_id || !provider || !provider_id) {
      return err(res, 400, "service_id, provider, provider_id wajib");
    }
    if (activeCount(user.id) >= MAX_ACTIVE) {
      return err(res, 429, `Maksimal ${MAX_ACTIVE} order aktif`);
    }

    const price = sellPrice(quoted_provider_price, MARKUP);
    if ((user.balance || 0) < price) return err(res, 402, "Saldo tidak cukup — top-up dulu di menu Dompet");

    user.balance -= price;
    syncUser(user);

    const orderId = uid("ord");
    const order = {
      id: orderId,
      user_id: user.id,
      service_id,
      provider,
      country_code: country_code || "6",
      provider_id,
      price,
      provider_price: Number(quoted_provider_price) || 0,
      status: "pending",
      number: null,
      otp: null,
      upstream_id: null,
      refunded: false,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + TIMEOUT_MS).toISOString(),
    };

    try {
      const json = await nokosFetch("/orders", {
        method: "POST",
        idempotencyKey: orderId,
        body: {
          service_id,
          provider,
          country_code: order.country_code,
          provider_id,
          quoted_price: Number(quoted_provider_price),
        },
      });
      const up = json.data || json;
      order.upstream_id = up.id || up.order_id;
      order.number = up.number || null;
      order.status = order.number ? "waiting_otp" : "pending";
      order.upstream_status = up.status;
    } catch (e) {
      user.balance += price;
      syncUser(user);
      order.status = "failed";
      order.refunded = true;
      db().orders.set(orderId, order);
      return err(res, e.status || 502, e.message || "Gagal order ke provider");
    }

    db().orders.set(orderId, order);
    db().ledger.set(uid("led"), {
      id: uid("led"),
      user_id: user.id,
      type: "order",
      amount: -price,
      balance_after: user.balance,
      ref_id: orderId,
      note: "Beli nomor",
      created_at: new Date().toISOString(),
    });

    return ok(res, { order, balance: user.balance, token: issueUserToken(user) });
  }

  if (req.method === "POST" && action === "cancel") {
    const body = await readBody(req);
    const order = db().orders.get(body.id);
    if (!order || order.user_id !== user.id) return err(res, 404, "Order tidak ditemukan");
    if (!["pending", "waiting_otp"].includes(order.status)) {
      return err(res, 400, "Order tidak bisa dibatalkan");
    }
    if (order.otp) return err(res, 400, "OTP sudah diterima");

    try {
      if (order.upstream_id) {
        await nokosFetch(`/orders/${encodeURIComponent(order.upstream_id)}`, { method: "DELETE" });
      }
    } catch {
      // continue
    }

    order.status = "cancelled";
    if (!order.refunded) {
      user.balance += order.price;
      order.refunded = true;
      syncUser(user);
      db().ledger.set(uid("led"), {
        id: uid("led"),
        user_id: user.id,
        type: "refund",
        amount: order.price,
        balance_after: user.balance,
        ref_id: order.id,
        note: "Refund cancel",
        created_at: new Date().toISOString(),
      });
    }
    db().orders.set(order.id, order);
    return ok(res, { order, balance: user.balance, token: issueUserToken(user) });
  }

  if (req.method === "POST" && action === "finish") {
    const body = await readBody(req);
    const order = db().orders.get(body.id);
    if (!order || order.user_id !== user.id) return err(res, 404, "Order tidak ditemukan");
    try {
      if (order.upstream_id) {
        await nokosFetch(`/orders/${encodeURIComponent(order.upstream_id)}/finish`, {
          method: "POST",
        });
      }
    } catch {
      // ignore
    }
    if (order.status === "waiting_otp" || order.status === "completed") {
      order.status = "completed";
      order.completed_at = order.completed_at || new Date().toISOString();
      db().orders.set(order.id, order);
    }
    return ok(res, { order, token: issueUserToken(user) });
  }

  return err(res, 404, "Not found");
}
