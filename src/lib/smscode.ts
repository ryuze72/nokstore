/**
 * SMSCode.gg API client (server-side only)
 * Base: https://api.smscode.gg  ·  Auth: Bearer  ·  /v1 IDR
 * OpenAPI: https://smscode.gg/openapi.yaml
 *
 * Harga toko:
 *  - Hemat (s2): harga jual 1 .. 2100
 *  - Express (s1): harga jual >= 2101
 */

import { applyMarkup } from "./markup";

const BASE = process.env.SMSCODE_API_BASE || "https://api.smscode.gg";
const TOKEN = () =>
  (process.env.SMSCODE_API_TOKEN || process.env.SMSCODE_TOKEN || "").trim();

/** Ceiling for Hemat (s2). Express starts above this. */
export const HEMAT_MAX_IDR = Number(process.env.SMSCODE_HEMAT_MAX_IDR || 2100);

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

export function isConfigured() {
  return TOKEN().length > 20;
}

type Json = Record<string, unknown>;

function platformId(service?: string): number {
  const k = String(service || "wa").trim().toLowerCase();
  if (SERVICE_TO_PLATFORM[k]) return SERVICE_TO_PLATFORM[k];
  const n = Number(k);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function serviceCode(service?: string): string {
  const k = String(service || "wa").trim().toLowerCase();
  if (k === "1" || k === "whatsapp") return "wa";
  if (k === "2" || k === "telegram") return "tg";
  return k || "wa";
}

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
        error: {
          code: "UNAUTHORIZED",
          message: "SMSCODE_API_TOKEN belum di-set di Vercel",
        },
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
  const timer = setTimeout(() => ctrl.abort(), 45000);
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

let countriesCache: {
  at: number;
  map: Map<
    number,
    { id: number; name: string; prefix: string; emoji: string; code: string }
  >;
} | null = null;

const productsCache = new Map<number, { at: number; products: Json[] }>();
const CACHE_MS = 60_000;

async function loadCountriesMap() {
  if (countriesCache && Date.now() - countriesCache.at < 10 * 60_000) {
    return countriesCache.map;
  }
  const r = await api("/v1/catalog/countries");
  const map = new Map<
    number,
    { id: number; name: string; prefix: string; emoji: string; code: string }
  >();
  if (r.ok) {
    const raw = r.json.data;
    const list = Array.isArray(raw) ? raw : [];
    for (const c of list) {
      const id = Number((c as Json).id);
      if (!Number.isFinite(id)) continue;
      map.set(id, {
        id,
        name: String((c as Json).name || `Country ${id}`),
        prefix: String((c as Json).dial_code || "").replace(/^\+/, ""),
        emoji: String((c as Json).emoji || ""),
        code: String((c as Json).code || ""),
      });
    }
  }
  countriesCache = { at: Date.now(), map };
  return map;
}

async function fetchAllProducts(platform: number): Promise<
  { ok: true; products: Json[] } | { ok: false; error: string }
> {
  const hit = productsCache.get(platform);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return { ok: true, products: hit.products };
  }

  const products: Json[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await api(
      `/v1/catalog/products?platform_id=${platform}&page=${page}&limit=1000`
    );
    if (!r.ok) {
      if (page === 1) return { ok: false, error: errMsg(r.json) };
      break;
    }
    const raw = r.json.data;
    const chunk = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as Json)?.products)
        ? ((raw as Json).products as Json[])
        : [];
    products.push(...chunk);
    const meta = r.json.meta as { count?: number; limit?: number } | undefined;
    const count = Number(meta?.count ?? chunk.length);
    const limit = Number(meta?.limit ?? 1000);
    if (chunk.length < limit || count < limit) break;
  }

  productsCache.set(platform, { at: Date.now(), products });
  return { ok: true, products };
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
  const r = await api("/v1/catalog/services");
  if (!r.ok) return { success: true as const, data: core };
  const raw = r.json.data;
  const list = Array.isArray(raw) ? raw : [];
  const extra = list
    .map((s: Json) => ({
      code: String(s.id ?? s.code ?? ""),
      name: String(s.name ?? s.code ?? ""),
    }))
    .filter(
      (s) =>
        s.code && !core.some((c) => c.code === s.code || c.name === s.name)
    );
  return { success: true as const, data: [...core, ...extra] };
}

export async function getCountries() {
  const map = await loadCountriesMap();
  const data = Array.from(map.values())
    .filter((c) => c.name)
    .map((c) => ({
      id: c.id,
      name: c.name,
      prefix: c.prefix,
      emoji: c.emoji,
      code: c.code,
    }));
  data.sort((a, b) => {
    if (a.id === 7) return -1;
    if (b.id === 7) return 1;
    return a.name.localeCompare(b.name);
  });
  return { success: true as const, data };
}

export type PriceTier = {
  priceIdr: number;
  costIdr: number;
  count: number;
  catalog_product_id?: number;
  provider_id?: string;
  product_id?: number;
};

export type CountryOffer = {
  countryId: number;
  countryName: string;
  dial: string;
  emoji: string;
  iso?: string;
  minPriceIdr: number;
  totalStock: number;
  tierCount: number;
  soldOut: boolean;
  tiers: PriceTier[];
};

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
  emoji?: string;
  dial?: string;
};

export async function getPrices(
  service?: string,
  country?: number,
  _maxPriceIdr?: number,
  server?: "s1" | "s2"
) {
  const plat = platformId(service);
  const svc = serviceCode(service);
  // s2 Hemat: 1..2100 | s1 Express: >= 2101
  const isExpress = server === "s1";
  const minCost = isExpress ? HEMAT_MAX_IDR + 1 : 1;
  const maxCost = isExpress ? 0 : HEMAT_MAX_IDR; // 0 = no upper for express

  const [cmap, fetched] = await Promise.all([
    loadCountriesMap(),
    fetchAllProducts(plat),
  ]);

  if (!fetched.ok) {
    return { success: false as const, error: fetched.error };
  }

  const byCountry = new Map<number, Json[]>();
  for (const p of fetched.products) {
    if (p.active === false) continue;
    const cid = Number(p.country_id);
    if (!Number.isFinite(cid)) continue;
    if (country != null && cid !== Number(country)) continue;
    const price = Number(p.price ?? 0);
    if (!Number.isFinite(price) || price <= 0) continue;
    if (price < minCost) continue;
    if (maxCost > 0 && price > maxCost) continue;
    if (!byCountry.has(cid)) byCountry.set(cid, []);
    byCountry.get(cid)!.push(p);
  }

  const countries: CountryOffer[] = [];
  const rows: PriceRow[] = [];

  for (const [cid, products] of byCountry) {
    const meta = cmap.get(cid);
    const countryName =
      meta?.name ||
      String(products[0]?.name || "")
        .replace(/^.*?-\s*/, "")
        .trim() ||
      `Country ${cid}`;
    const dial = meta?.prefix ? `+${meta.prefix.replace(/^\+/, "")}` : "";
    const emoji = meta?.emoji || "";
    const iso = meta?.code || "";

    const tierMap = new Map<number, PriceTier>();
    for (const p of products) {
      const costIdr = Math.ceil(Number(p.price));
      const avail = Number(p.available ?? 0);
      const sell = applyMarkup(
        costIdr,
        undefined,
        cid,
        isExpress ? "s1" : "s2"
      );
      const prev = tierMap.get(costIdr);
      if (!prev || avail > prev.count) {
        tierMap.set(costIdr, {
          priceIdr: sell,
          costIdr,
          count: Math.max(0, avail),
          catalog_product_id: Number(p.catalog_product_id ?? 0) || undefined,
          provider_id: String(p.id ?? ""),
          product_id: Number(p.id ?? 0) || undefined,
        });
      }
    }

    const tiers = Array.from(tierMap.values()).sort(
      (a, b) => a.costIdr - b.costIdr
    );

    const inStock = tiers.filter((t) => t.count > 0);
    const totalStock = tiers.reduce((s, t) => s + t.count, 0);
    const minPriceIdr = inStock.length
      ? Math.min(...inStock.map((t) => t.priceIdr))
      : tiers.length
        ? Math.min(...tiers.map((t) => t.priceIdr))
        : 0;

    countries.push({
      countryId: cid,
      countryName,
      dial,
      emoji,
      iso,
      minPriceIdr,
      totalStock,
      tierCount: tiers.length,
      soldOut: totalStock <= 0,
      tiers,
    });

    for (const t of tiers) {
      rows.push({
        countryId: cid,
        countryName,
        service: svc,
        costUsd: 0,
        count: t.count,
        costIdr: t.costIdr,
        priceIdr: t.priceIdr,
        provider_id: t.provider_id,
        quoted_price: t.costIdr,
        catalog_product_id: t.catalog_product_id,
        product_id: t.product_id,
        emoji,
        dial,
      });
    }
  }

  countries.sort((a, b) => {
    if (a.soldOut !== b.soldOut) return a.soldOut ? 1 : -1;
    if (a.countryId === 7) return -1;
    if (b.countryId === 7) return 1;
    return a.minPriceIdr - b.minPriceIdr;
  });

  return {
    success: true as const,
    data: {
      rows,
      countries,
      markup: 0,
      store_markup_pct: 0,
      usd_idr_rate: 0,
      supplier: "smscode",
      hemat_max: HEMAT_MAX_IDR,
      mode: isExpress ? "express" : "hemat",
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
  const maxPrice =
    opts.maxPrice || opts.estimatePrice || HEMAT_MAX_IDR * 20 || 50000;

  let catalogProductId = opts.catalogProductId;
  if (!catalogProductId) {
    const prices = await getPrices(
      opts.service,
      opts.country,
      undefined,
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
    let tier = prices.data.rows.find(
      (r) =>
        (opts.providerId && r.provider_id === opts.providerId) ||
        r.costIdr === Math.ceil(maxPrice)
    );
    if (!tier) {
      const under = prices.data.rows.filter(
        (r) => r.costIdr <= maxPrice && r.count > 0
      );
      tier =
        under[under.length - 1] ||
        prices.data.rows.find((r) => r.count > 0);
    }
    catalogProductId = tier?.catalog_product_id;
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

  // Response: { success, data: { orders: [ { id, phone_number, amount, ... } ] } }
  const envelope = (r.json.data || r.json) as Json;
  const orders = Array.isArray(envelope.orders)
    ? (envelope.orders as Json[])
    : Array.isArray(r.json.orders)
      ? (r.json.orders as Json[])
      : [];
  const order = (orders[0] || envelope) as Json;

  const activationId = order.id ?? order.order_id;
  // Official field is phone_number (OpenAPI)
  const phone = String(
    order.phone_number ||
      order.phone ||
      order.number ||
      order.msisdn ||
      ""
  )
    .replace(/^\+/, "")
    .replace(/\s+/g, "");

  const costPrice = Number(
    order.amount ?? order.price ?? order.cost ?? maxPrice ?? 0
  );
  const sell = applyMarkup(
    costPrice,
    undefined,
    opts.country,
    opts.server === "s1" ? "s1" : "s2"
  );

  if (!activationId) {
    console.error("[smscode.getNumber] missing id", JSON.stringify(r.json).slice(0, 500));
    return {
      success: false as const,
      error: "Respon SMSCode tidak lengkap (order id kosong)",
    };
  }
  if (!phone) {
    console.error("[smscode.getNumber] missing phone", JSON.stringify(order).slice(0, 500));
    return {
      success: false as const,
      error: "Respon SMSCode tidak lengkap (phone_number kosong)",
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
      status: String(order.status || "ACTIVE"),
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
      phone:
        String(o.phone_number || o.phone || o.number || "")
          .replace(/^\+/, "") || undefined,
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
