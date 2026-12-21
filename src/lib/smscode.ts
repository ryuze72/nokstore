/**
 * SMSCode.gg API client (server-side only)
 * Docs: https://smscode.gg/docs  |  Base: https://api.smscode.gg
 * Auth: Authorization: Bearer <token>
 * Prefer /v1 (IDR integers).
 */

import { applyMarkup } from "./markup";

const BASE = process.env.SMSCODE_API_BASE || "https://api.smscode.gg";
const TOKEN = () =>
  (process.env.SMSCODE_API_TOKEN || process.env.SMSCODE_TOKEN || "").trim();

/** Max sell/list price ceiling for catalog tiers (user request ~2.1k) */
export const SMSCODE_MAX_LIST_PRICE_IDR = Number(
  process.env.SMSCODE_MAX_PRICE_IDR || 2100
);

export function isConfigured() {
  return TOKEN().length > 20;
}

type Json = Record<string, unknown>;

async function api(
  path: string,
  opts: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    idempotencyKey?: string;
  } = {}
): Promise<{ ok: boolean; status: number; json: Json }> {
  const token = TOKEN();
  if (!token) {
    return {
      ok: false,
      status: 0,
      json: { success: false, error: { code: "UNAUTHORIZED", message: "SMSCODE_API_TOKEN belum di-set" } },
    };
  }
  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };
  if (opts.body) headers["Content-Type"] = "application/json";
  if (opts.idempotencyKey) {
    headers["idempotency-key"] = opts.idempotencyKey;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: opts.method || "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      signal: ctrl.signal,
    });
    let json: Json = {};
    try {
      json = (await res.json()) as Json;
    } catch {
      json = { success: false, error: { message: `Invalid JSON (${res.status})` } };
    }
    return { ok: res.ok && json.success !== false, status: res.status, json };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch failed";
    return {
      ok: false,
      status: 0,
      json: {
        success: false,
        error: {
          message: /abort/i.test(msg) ? "Timeout koneksi SMSCode" : msg,
        },
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function errMsg(json: Json): string {
  const e = json.error;
  if (e && typeof e === "object") {
    const o = e as { code?: string; message?: string };
    return o.message || o.code || "SMSCode error";
  }
  return String(json.error || json.message || "SMSCode error");
}

export async function getBalance() {
  const r = await api("/v1/account/balance");
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };
  const data = (r.json.data || r.json) as Json;
  const bal = Number(
    data.balance ?? data.amount ?? (data as { available?: number }).available ?? 0
  );
  return { success: true as const, data: { balance: bal, raw: r.json } };
}

export async function getServices() {
  // Map SMSCode platforms → { code, name } for store UI
  const r = await api("/v1/catalog/services?country_id=7");
  if (!r.ok) {
    // fallback minimal WhatsApp
    return {
      success: true as const,
      data: [{ code: "1", name: "WhatsApp" }],
    };
  }
  const raw = r.json.data;
  const list = Array.isArray(raw) ? raw : [];
  const mapped = list
    .map((s: Json) => ({
      code: String(s.id ?? s.code ?? ""),
      name: String(s.name ?? s.code ?? ""),
    }))
    .filter((s) => s.code);
  // Ensure WhatsApp first
  mapped.sort((a, b) => {
    const aw = /whatsapp/i.test(a.name) ? 0 : 1;
    const bw = /whatsapp/i.test(b.name) ? 0 : 1;
    if (aw !== bw) return aw - bw;
    return a.name.localeCompare(b.name);
  });
  return { success: true as const, data: mapped.length ? mapped : [{ code: "1", name: "WhatsApp" }] };
}

export async function getCountries() {
  return {
    success: true as const,
    data: [{ id: 7, name: "Indonesia", prefix: "62" }],
  };
}

export type PriceRow = {
  countryId: number;
  service: string;
  costUsd: number;
  count: number;
  costIdr: number;
  priceIdr: number;
  provider_id?: string;
  quoted_price?: number;
  catalog_product_id?: number;
  product_id?: number;
};

/** List product tiers for a service (platform_id) in Indonesia, price ≤ max */
export async function getPrices(
  service?: string,
  country?: number,
  maxPriceIdr = SMSCODE_MAX_LIST_PRICE_IDR
) {
  const platformId = Number(service || 1) || 1;
  const countryId = country === 6 ? 7 : country || 7;
  const r = await api(
    `/v1/catalog/products?country_id=${countryId}&platform_id=${platformId}`
  );
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };

  const raw = r.json.data;
  const products = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as Json)?.products)
      ? ((raw as Json).products as Json[])
      : [];

  const rows: PriceRow[] = [];
  for (const p of products) {
    const price = Number(p.price ?? 0);
    const avail = Number(p.available ?? 0);
    const active = p.active !== false;
    if (!active || !Number.isFinite(price) || price <= 0) continue;
    if (avail <= 0) continue;
    if (price > maxPriceIdr) continue;

    const costIdr = Math.ceil(price);
    const sell = applyMarkup(costIdr, undefined, 7, "s2");
    rows.push({
      countryId: 7,
      service: String(platformId),
      costUsd: 0,
      count: avail,
      costIdr,
      priceIdr: sell,
      provider_id: String(p.id ?? ""),
      quoted_price: costIdr,
      catalog_product_id: Number(p.catalog_product_id ?? 0) || undefined,
      product_id: Number(p.id ?? 0) || undefined,
    });
  }

  rows.sort((a, b) => a.costIdr - b.costIdr);

  return {
    success: true as const,
    data: {
      rows,
      markup: 0,
      store_markup_pct: 0,
      usd_idr_rate: 0,
    },
  };
}

export async function getNumber(opts: {
  service: string;
  country?: number;
  idempotencyKey?: string;
  estimatePrice?: number;
  maxPrice?: number;
  catalogProductId?: number;
  providerId?: string;
}) {
  const platformId = Number(opts.service || 1) || 1;
  const countryId = opts.country === 6 ? 7 : opts.country || 7;

  // Resolve catalog_product_id if missing — use WhatsApp ID products
  let catalogProductId = opts.catalogProductId;
  const maxPrice =
    opts.maxPrice ||
    opts.estimatePrice ||
    SMSCODE_MAX_LIST_PRICE_IDR;

  if (!catalogProductId) {
    const prices = await getPrices(String(platformId), countryId, maxPrice);
    if (!prices.success || !prices.data?.rows?.length) {
      return {
        success: false as const,
        error: prices.success === false ? prices.error : "Tidak ada stok di harga ini",
      };
    }
    // pick closest tier ≤ maxPrice
    const tier =
      prices.data.rows.filter((r) => r.costIdr <= maxPrice).pop() ||
      prices.data.rows[0];
    catalogProductId = tier.catalog_product_id;
  }

  if (!catalogProductId) {
    return { success: false as const, error: "catalog_product_id tidak ditemukan" };
  }

  const idem =
    opts.idempotencyKey ||
    `sc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const r = await api("/v1/orders/create", {
    method: "POST",
    idempotencyKey: idem,
    body: {
      catalog_product_id: catalogProductId,
      max_price: Math.ceil(maxPrice),
      quantity: 1,
    },
  });

  if (!r.ok) {
    return { success: false as const, error: errMsg(r.json) };
  }

  const data = (r.json.data || r.json) as Json;
  const orders = (data.orders as Json[]) || (Array.isArray(data) ? data : []);
  const order = (orders[0] || data) as Json;

  const activationId = order.id ?? order.order_id;
  const phone = String(order.phone || order.number || "")
    .replace(/^\+/, "")
    .replace(/\s+/g, "");
  const costPrice = Number(
    order.price ?? order.amount ?? order.cost ?? maxPrice ?? 0
  );
  const sell = applyMarkup(costPrice, undefined, 7, "s2");

  if (!activationId || !phone) {
    return {
      success: false as const,
      error: "Respon SMSCode tidak lengkap (phone/id kosong)",
    };
  }

  return {
    success: true as const,
    data: {
      activation_id: activationId as string | number,
      phone,
      price: costPrice,
      cost_price: costPrice,
      sell_price: sell,
      profit: sell - costPrice,
      expires_at: String(order.expires_at || order.expires || ""),
      supplier: "smscode",
      status: String(order.status || "PENDING"),
    },
  };
}

export async function getStatus(id: string | number) {
  const r = await api(`/v1/orders/${encodeURIComponent(String(id))}`);
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };
  const o = (r.json.data || r.json) as Json;

  const otp = String(
    o.otp_code || o.otp || o.code || ""
  ).trim() || undefined;
  const sms = String(o.otp_message || o.sms || o.message || "").trim() || undefined;
  const statusRaw = String(o.status || "").toUpperCase();

  let status = "STATUS_WAIT_CODE";
  if (otp) status = "STATUS_OK";
  else if (/CANCEL|EXPIRED|FAIL|FINISH/i.test(statusRaw)) status = statusRaw;
  else if (o.can_cancel === false && !otp) status = statusRaw || "STATUS_WAIT_CODE";

  return {
    success: true as const,
    data: {
      status,
      code: otp,
      otp,
      sms,
      phone: String(o.phone || o.number || "").replace(/^\+/, "") || undefined,
      can_cancel: o.can_cancel === true,
      raw_status: statusRaw,
    },
  };
}

export async function cancelActivation(id: string | number) {
  const r = await api("/v1/orders/cancel", {
    method: "POST",
    body: { order_id: Number(id) || id },
  });
  // Some APIs take path id
  if (!r.ok) {
    const r2 = await api(`/v1/orders/${encodeURIComponent(String(id))}/cancel`, {
      method: "POST",
      body: {},
    });
    if (!r2.ok) return { success: false as const, error: errMsg(r2.json) };
    return { success: true as const, data: r2.json };
  }
  return { success: true as const, data: r.json };
}

export async function finishOrder(id: string | number) {
  const r = await api("/v1/orders/finish", {
    method: "POST",
    body: { order_id: Number(id) || id },
  });
  if (!r.ok) {
    return { success: false as const, error: errMsg(r.json) };
  }
  return { success: true as const, data: r.json };
}
