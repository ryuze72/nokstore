/**
 * SMSCode.gg client — aligned to OpenAPI 3.1
 * Base: https://api.smscode.gg
 *
 * Flow (sama web smscode.gg):
 *   Layanan → Negara → Operator (default Any) → Produk (harga+stok)
 *
 * Order:
 *   - Tier spesifik → body.product_id (id produk/tier)
 *   - Auto Any → catalog_product_id + max_price + policy:cheapest
 *     (SMSCode yang pilih provider di belakang)
 */

import { applyMarkup } from "./markup";

const BASE = process.env.SMSCODE_API_BASE || "https://api.smscode.gg";
const TOKEN = () =>
  (process.env.SMSCODE_API_TOKEN || process.env.SMSCODE_TOKEN || "").trim();

export const HEMAT_MAX_IDR = Number(process.env.SMSCODE_HEMAT_MAX_IDR || 2100);

const SERVICE_TO_PLATFORM: Record<string, number> = {
  "1": 1, wa: 1, whatsapp: 1,
  "2": 2, tg: 2, telegram: 2,
  "3": 3, ig: 3, instagram: 3,
  "4": 4, fb: 4, facebook: 4,
  "5": 5, go: 5, google: 5, gmail: 5,
  "7": 7, tt: 7, tiktok: 7,
  "8": 8, ds: 8, discord: 8,
  "16": 16, nf: 16, netflix: 16,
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
        error: { message: "SMSCODE_API_TOKEN belum di-set di Vercel" },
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
      json = {
        success: false,
        error: { message: `Invalid JSON (${res.status})` },
      };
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
const CACHE_MS = 45_000;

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
    const list = Array.isArray(r.json.data) ? (r.json.data as Json[]) : [];
    for (const c of list) {
      const id = Number(c.id);
      if (!Number.isFinite(id)) continue;
      map.set(id, {
        id,
        name: String(c.name || `Country ${id}`),
        prefix: String(c.dial_code || "").replace(/^\+/, ""),
        emoji: String(c.emoji || ""),
        code: String(c.code || ""),
      });
    }
  }
  countriesCache = { at: Date.now(), map };
  return map;
}

async function fetchAllProducts(
  platform: number,
  countryId?: number
): Promise<{ ok: true; products: Json[] } | { ok: false; error: string }> {
  const cacheKey = countryId ? platform * 10000 + countryId : platform;
  const hit = productsCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return { ok: true, products: hit.products };
  }

  const products: Json[] = [];
  for (let page = 1; page <= 20; page++) {
    let path = `/v1/catalog/products?platform_id=${platform}&page=${page}&limit=1000&sort=price_asc`;
    if (countryId) path += `&country_id=${countryId}`;
    const r = await api(path);
    if (!r.ok) {
      if (page === 1) return { ok: false, error: errMsg(r.json) };
      break;
    }
    const raw = r.json.data;
    const chunk = Array.isArray(raw) ? (raw as Json[]) : [];
    products.push(...chunk);
    const meta = r.json.meta as { count?: number; limit?: number } | undefined;
    const count = Number(meta?.count ?? chunk.length);
    const limit = Number(meta?.limit ?? 1000);
    if (chunk.length < limit || count < limit) break;
  }

  productsCache.set(cacheKey, { at: Date.now(), products });
  return { ok: true, products };
}

/** Operators for country+service — first entry is usually Any */
export async function getOperators(countryId: number, service?: string) {
  const plat = platformId(service);
  const r = await api(
    `/v1/catalog/operators?country_id=${countryId}&platform_id=${plat}`
  );
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };
  const list = Array.isArray(r.json.data) ? (r.json.data as Json[]) : [];
  return {
    success: true as const,
    data: list.map((o) => ({
      operator_id: o.operator_id == null ? null : Number(o.operator_id),
      code: String(o.code || ""),
      name: String(o.name || ""),
    })),
  };
}

export async function getBalance() {
  // OpenAPI: GET /v1/balance
  const r = await api("/v1/balance");
  if (!r.ok) {
    // fallback legacy path if any
    const r2 = await api("/v1/account/balance");
    if (!r2.ok) return { success: false as const, error: errMsg(r.json) };
    const data = (r2.json.data || r2.json) as Json;
    return {
      success: true as const,
      data: { balance: Number(data.balance ?? data.amount ?? 0), raw: r2.json },
    };
  }
  const data = (r.json.data || r.json) as Json;
  return {
    success: true as const,
    data: { balance: Number(data.balance ?? data.amount ?? 0), raw: r.json },
  };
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
  const list = Array.isArray(r.json.data) ? (r.json.data as Json[]) : [];
  const extra = list
    .map((s) => ({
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
  const data = Array.from(map.values()).map((c) => ({
    id: c.id,
    name: c.name,
    prefix: c.prefix,
    emoji: c.emoji,
    code: c.code,
  }));
  data.sort((a, b) =>
    a.id === 7 ? -1 : b.id === 7 ? 1 : a.name.localeCompare(b.name)
  );
  return { success: true as const, data };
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
  emoji?: string;
  dial?: string;
  iso?: string;
  operator_id?: number | null;
  operator_name?: string;
  /** score: stok tinggi + harga rendah → potensi OTP lebih baik di harga hemat */
  score?: number;
};

/**
 * Heuristik "murah tapi stok sehat" (API tidak expose % OTP sukses).
 * skor = available / sqrt(price) — favor stok besar di harga rendah.
 */
function tierScore(price: number, available: number): number {
  if (available <= 0 || price <= 0) return 0;
  return available / Math.sqrt(price);
}

export async function getPrices(
  service?: string,
  country?: number,
  _max?: number,
  server?: "s1" | "s2"
) {
  const plat = platformId(service);
  const svc = serviceCode(service);
  const isExpress = server === "s1";
  const minCost = isExpress ? HEMAT_MAX_IDR + 1 : 1;
  const maxCost = isExpress ? 0 : HEMAT_MAX_IDR;

  const [cmap, fetched] = await Promise.all([
    loadCountriesMap(),
    fetchAllProducts(plat, country),
  ]);
  if (!fetched.ok) return { success: false as const, error: fetched.error };

  // Default: Any operator only (operator_id null) — sama "Any" di smscode.gg
  // Produk dengan operator spesifik tetap ikut jika tidak ada any di harga itu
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

  const rows: PriceRow[] = [];
  const countries: {
    countryId: number;
    countryName: string;
    dial: string;
    emoji: string;
    iso?: string;
    minPriceIdr: number;
    totalStock: number;
    tierCount: number;
    soldOut: boolean;
    tiers: {
      priceIdr: number;
      costIdr: number;
      count: number;
      catalog_product_id?: number;
      product_id?: number;
      provider_id?: string;
      score?: number;
    }[];
  }[] = [];

  for (const [cid, products] of byCountry) {
    const meta = cmap.get(cid);
    const countryName = meta?.name || `Country ${cid}`;
    const dial = meta?.prefix ? `+${meta.prefix}` : "";
    const emoji = meta?.emoji || "";
    const iso = meta?.code || "";

    // Prefer Any (operator_id null). If empty, fall back to all.
    const anyOnly = products.filter((p) => p.operator_id == null);
    const pool = anyOnly.length ? anyOnly : products;

    // Dedupe by product id (tier id) — each SMSCode product row is unique id
    const tierMap = new Map<
      number,
      {
        priceIdr: number;
        costIdr: number;
        count: number;
        catalog_product_id?: number;
        product_id?: number;
        provider_id?: string;
        operator_id?: number | null;
        operator_name?: string;
        score: number;
      }
    >();

    for (const p of pool) {
      const costIdr = Math.ceil(Number(p.price));
      const avail = Math.max(0, Number(p.available ?? 0));
      const sell = applyMarkup(
        costIdr,
        undefined,
        cid,
        isExpress ? "s1" : "s2"
      );
      const pid = Number(p.id ?? 0);
      const score = tierScore(costIdr, avail);
      const prev = tierMap.get(pid || costIdr);
      if (!prev || avail > prev.count) {
        tierMap.set(pid || costIdr, {
          priceIdr: sell,
          costIdr,
          count: avail,
          catalog_product_id: Number(p.catalog_product_id ?? 0) || undefined,
          product_id: pid || undefined,
          provider_id: String(p.id ?? ""),
          operator_id:
            p.operator_id == null ? null : Number(p.operator_id),
          operator_name: p.operator_name
            ? String(p.operator_name)
            : undefined,
          score,
        });
      }
    }

    // Sort: score desc then price asc — murah + stok sehat di atas
    let tiers = Array.from(tierMap.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.costIdr - b.costIdr;
    });

    // For display list still show price-asc for user clarity
    const tiersByPrice = [...tiers].sort((a, b) => a.costIdr - b.costIdr);

    const totalStock = tiersByPrice.reduce((s, t) => s + t.count, 0);
    const inStock = tiersByPrice.filter((t) => t.count > 0);
    const minPriceIdr = inStock.length
      ? Math.min(...inStock.map((t) => t.priceIdr))
      : tiersByPrice[0]?.priceIdr || 0;

    countries.push({
      countryId: cid,
      countryName,
      dial,
      emoji,
      iso,
      minPriceIdr,
      totalStock,
      tierCount: tiersByPrice.length,
      soldOut: totalStock <= 0,
      tiers: tiersByPrice,
    });

    for (const t of tiersByPrice) {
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
        iso,
        operator_id: t.operator_id,
        operator_name: t.operator_name,
        score: t.score,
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
      operator_mode: "any",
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
  productId?: number;
  providerId?: string;
  server?: "s1" | "s2";
}) {
  const maxPrice =
    opts.maxPrice || opts.estimatePrice || HEMAT_MAX_IDR * 20 || 50000;

  let productId = opts.productId;
  let catalogProductId = opts.catalogProductId;

  // Resolve from provider_id string if numeric
  if (!productId && opts.providerId && /^\d+$/.test(opts.providerId)) {
    productId = Number(opts.providerId);
  }

  // Auto-pick: prefer high-score tier under maxPrice (Any pool)
  if (!productId && !catalogProductId) {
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
    const under = prices.data.rows
      .filter((r) => r.costIdr <= maxPrice && r.count > 0)
      .sort((a, b) => (b.score || 0) - (a.score || 0));
    const best = under[0] || prices.data.rows.find((r) => r.count > 0);
    productId = best?.product_id;
    catalogProductId = best?.catalog_product_id;
  }

  const idem =
    opts.idempotencyKey ||
    `sc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  // OpenAPI: exactly one of product_id | catalog_product_id
  // product_id = tier pasti (harga yang user pilih)
  // catalog_product_id + policy cheapest = Auto Any / routing SMSCode
  let body: Record<string, unknown>;
  if (productId) {
    body = { product_id: productId, quantity: 1 };
  } else if (catalogProductId) {
    body = {
      catalog_product_id: catalogProductId,
      max_price: Math.ceil(maxPrice),
      policy: "cheapest",
      quantity: 1,
    };
  } else {
    return {
      success: false as const,
      error: "Produk SMSCode tidak ditemukan",
    };
  }

  const r = await api("/v1/orders/create", {
    method: "POST",
    idempotencyKey: idem,
    body,
  });
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };

  const envelope = (r.json.data || r.json) as Json;
  const orders = Array.isArray(envelope.orders)
    ? (envelope.orders as Json[])
    : [];
  const order = (orders[0] || envelope) as Json;
  const activationId = order.id ?? order.order_id;
  const phone = String(
    order.phone_number || order.phone || order.number || ""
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
    return {
      success: false as const,
      error: "Respon SMSCode tidak lengkap (order id kosong)",
    };
  }
  if (!phone) {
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
      expires_at: String(order.expires_at || ""),
      supplier: "smscode",
      status: String(order.status || "ACTIVE"),
      operator_name: order.operator_name
        ? String(order.operator_name)
        : undefined,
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
        String(o.phone_number || o.phone || "").replace(/^\+/, "") ||
        undefined,
      can_cancel: o.can_cancel === true,
      raw_status: statusRaw,
    },
  };
}

export async function cancelActivation(id: string | number) {
  const orderId = Number(id);
  const r = await api("/v1/orders/cancel", {
    method: "POST",
    body: { id: Number.isFinite(orderId) ? orderId : id },
  });
  if (!r.ok) {
    const code =
      r.json && typeof r.json.error === "object" && r.json.error
        ? (r.json.error as { code?: string }).code
        : undefined;
    const msg = errMsg(r.json);
    if (
      code === "CANCEL_TOO_EARLY" ||
      /too early|minimum-cancel|cancel window/i.test(msg)
    ) {
      return {
        success: false as const,
        error: "Tunggu 5 menit untuk membatalkan",
      };
    }
    if (/deserialize|missing field|invalid json|expected/i.test(msg)) {
      return {
        success: false as const,
        error: "Tunggu 5 menit untuk membatalkan",
      };
    }
    return { success: false as const, error: msg };
  }
  return { success: true as const, data: r.json };
}

export async function finishOrder(id: string | number) {
  const r = await api("/v1/orders/finish", {
    method: "POST",
    body: { id: Number(id) || id },
  });
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };
  return { success: true as const, data: r.json };
}
