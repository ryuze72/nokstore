/**
 * SMSCode.gg API client (server-side only)
 * /v1 IDR · Bearer token · multi-tier products
 *
 * UI Nokos uses SMS-Activate-style country ids (Indonesia = 6).
 * SMSCode Indonesia country_id = 7 → always remap to 6 for the store UI.
 */

import { applyMarkup } from "./markup";

const BASE = process.env.SMSCODE_API_BASE || "https://api.smscode.gg";
const TOKEN = () =>
  (process.env.SMSCODE_API_TOKEN || process.env.SMSCODE_TOKEN || "").trim();

export const SMSCODE_MAX_LIST_PRICE_IDR = Number(
  process.env.SMSCODE_MAX_PRICE_IDR || 2100
);

/** Store/UI service code → SMSCode platform_id */
const SERVICE_TO_PLATFORM: Record<string, number> = {
  "1": 1,
  wa: 1,
  whatsapp: 1,
  "2": 2,
  tg: 2,
  telegram: 2,
  "3": 3,
  ig: 3,
  instagram: 3,
  "4": 4,
  fb: 4,
  facebook: 4,
  "5": 5,
  go: 5,
  google: 5,
  gmail: 5,
  "7": 7,
  tt: 7,
  tiktok: 7,
  "8": 8,
  ds: 8,
  discord: 8,
  "16": 16,
  nf: 16,
  netflix: 16,
};

/** SMSCode country_id → store countryId (SMS-Activate style). Indonesia 7→6 */
const SMS_COUNTRY_TO_STORE: Record<number, number> = {
  7: 6, // Indonesia
  6: 5, // Myanmar in SMS? keep careful — only remap known Indonesia
};

function platformId(service?: string): number {
  const k = String(service || "wa").trim().toLowerCase();
  if (SERVICE_TO_PLATFORM[k]) return SERVICE_TO_PLATFORM[k];
  const n = Number(k);
  if (Number.isFinite(n) && n > 0) return n;
  return 1; // WhatsApp default
}

function storeCountryId(smsCountryId: number): number {
  if (smsCountryId === 7) return 6; // Indonesia
  return SMS_COUNTRY_TO_STORE[smsCountryId] ?? smsCountryId;
}

function smsCountryId(storeId?: number): number {
  if (storeId == null || storeId === 6) return 7; // Indonesia
  // reverse common
  if (storeId === 7) return 7; // if UI somehow passes 7, still Indo on SMSCode? risky
  return storeId === 6 ? 7 : storeId;
}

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
      json: {
        success: false,
        error: { code: "UNAUTHORIZED", message: "SMSCODE_API_TOKEN belum di-set di Vercel" },
      },
    };
  }
  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };
  if (opts.body) headers["Content-Type"] = "application/json";
  if (opts.idempotencyKey) headers["idempotency-key"] = opts.idempotencyKey;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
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
  // Store UI expects classic codes (wa, tg, …) first
  const core = [
    { code: "wa", name: "WhatsApp" },
    { code: "tg", name: "Telegram" },
    { code: "ig", name: "Instagram" },
    { code: "fb", name: "Facebook" },
    { code: "go", name: "Google" },
    { code: "tt", name: "TikTok" },
    { code: "ds", name: "Discord" },
    { code: "nf", name: "Netflix" },
  ];
  const r = await api("/v1/catalog/services?country_id=7");
  if (!r.ok) return { success: true as const, data: core };
  const raw = r.json.data;
  const list = Array.isArray(raw) ? raw : [];
  const extra = list
    .map((s: Json) => ({
      code: String(s.id ?? s.code ?? ""),
      name: String(s.name ?? s.code ?? ""),
    }))
    .filter((s) => s.code && !core.some((c) => c.code === s.code));
  return { success: true as const, data: [...core, ...extra] };
}

export async function getCountries() {
  // Always expose Indonesia as store id 6 so UI flags/regions work
  return {
    success: true as const,
    data: [{ id: 6, name: "Indonesia", prefix: "62" }],
  };
}

export type PriceRow = {
  countryId: number;
  countryName?: string;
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

export async function getPrices(
  service?: string,
  country?: number,
  maxPriceIdr = SMSCODE_MAX_LIST_PRICE_IDR,
  server?: "s1" | "s2"
) {
  const plat = platformId(service);
  const smsCid = smsCountryId(country);
  // Express (s1): prefer mid-tier (often more reliable stock), still ≤ max
  // Hemat (s2): all tiers including cheapest
  const r = await api(
    `/v1/catalog/products?country_id=${smsCid}&platform_id=${plat}`
  );
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };

  const raw = r.json.data;
  const products = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as Json)?.products)
      ? ((raw as Json).products as Json[])
      : [];

  let rows: PriceRow[] = [];
  for (const p of products) {
    const price = Number(p.price ?? 0);
    const avail = Number(p.available ?? 0);
    const active = p.active !== false;
    if (!active || !Number.isFinite(price) || price <= 0 || avail <= 0) continue;
    if (price > maxPriceIdr) continue;

    const costIdr = Math.ceil(price);
    const sell = applyMarkup(costIdr, undefined, 6, server === "s1" ? "s1" : "s2");
    rows.push({
      countryId: 6,
      countryName: "Indonesia",
      service: String(service || "wa").toLowerCase() === "1" ? "wa" : String(service || "wa"),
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

  // Express: drop the absolute cheapest 20% (often noisier), keep rest ≤ max
  if (server === "s1" && rows.length > 3) {
    const cut = Math.max(1, Math.floor(rows.length * 0.2));
    rows = rows.slice(cut);
  }

  // Deduplicate identical sell prices — keep highest stock
  const byPrice = new Map<number, PriceRow>();
  for (const r0 of rows) {
    const prev = byPrice.get(r0.priceIdr);
    if (!prev || r0.count > prev.count) byPrice.set(r0.priceIdr, r0);
  }
  rows = Array.from(byPrice.values()).sort((a, b) => a.costIdr - b.costIdr);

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
  server?: "s1" | "s2";
}) {
  const plat = platformId(opts.service);
  const smsCid = smsCountryId(opts.country);
  const maxPrice =
    opts.maxPrice ||
    opts.estimatePrice ||
    SMSCODE_MAX_LIST_PRICE_IDR;

  let catalogProductId = opts.catalogProductId;
  if (!catalogProductId) {
    const prices = await getPrices(
      opts.service,
      opts.country,
      maxPrice,
      opts.server
    );
    if (!prices.success || !prices.data?.rows?.length) {
      return {
        success: false as const,
        error:
          prices.success === false
            ? prices.error
            : "Tidak ada stok di harga ini",
      };
    }
    // Prefer exact quoted tier, else closest ≤ max
    let tier = prices.data.rows.find(
      (r) =>
        (opts.providerId && r.provider_id === opts.providerId) ||
        r.costIdr === Math.ceil(maxPrice)
    );
    if (!tier) {
      const under = prices.data.rows.filter((r) => r.costIdr <= maxPrice);
      tier = under[under.length - 1] || prices.data.rows[0];
    }
    catalogProductId = tier.catalog_product_id;
  }

  if (!catalogProductId) {
    return { success: false as const, error: "Produk SMSCode tidak ditemukan" };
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

  if (!r.ok) return { success: false as const, error: errMsg(r.json) };

  const data = (r.json.data || r.json) as Json;
  const orders = (data.orders as Json[]) || [];
  const order = (orders[0] || data) as Json;
  const activationId = order.id ?? order.order_id;
  const phone = String(order.phone || order.number || "")
    .replace(/^\+/, "")
    .replace(/\s+/g, "");
  const costPrice = Number(
    order.price ?? order.amount ?? order.cost ?? maxPrice ?? 0
  );
  const sell = applyMarkup(
    costPrice,
    undefined,
    6,
    opts.server === "s1" ? "s1" : "s2"
  );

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
  const otp =
    String(o.otp_code || o.otp || o.code || "").trim() || undefined;
  const sms =
    String(o.otp_message || o.sms || o.message || "").trim() || undefined;
  const statusRaw = String(o.status || "").toUpperCase();

  let status = "STATUS_WAIT_CODE";
  if (otp) status = "STATUS_OK";
  else if (/CANCEL|EXPIRED|FAIL|FINISH/i.test(statusRaw)) status = statusRaw;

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
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };
  return { success: true as const, data: r.json };
}
