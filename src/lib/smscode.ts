import { applyMarkup } from "./markup";

/**
 * SMSCode.gg client — aligned to OpenAPI 3.1
 * Base: https://api.smscode.gg
 *
 * Flow (sama web smscode.gg):
 *   Layanan → Negara → Operator (default Any) → Produk (harga+stok)
 *
 * Order:
 *   - Tier spesifik → product_id
 *   - Auto Any → catalog_product_id + max_price + policy:cheapest
 *   - Jika product_id kosong → auto-resolve produk termurah berstok dari katalog
 */

const BASE = "https://api.smscode.gg";

export const HEMAT_MAX_IDR = Number(process.env.SMSCODE_HEMAT_MAX_IDR || 2100);

type Json = Record<string, unknown>;

function token() {
  return (
    process.env.SMSCODE_API_TOKEN ||
    process.env.SMSCODE_TOKEN ||
    process.env.SMSCODE_BEARER ||
    ""
  ).trim();
}

export function isConfigured() {
  return token().length > 10;
}

function errMsg(j: Json | null): string {
  if (!j) return "SMSCode error";
  const e = j.error as { message?: string } | string | undefined;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && e.message) return String(e.message);
  if (j.message) return String(j.message);
  return "SMSCode error";
}

async function api(path: string, init?: RequestInit & { json?: unknown }) {
  const t = token();
  if (!t) return { ok: false as const, status: 0, json: { error: "SMSCODE_API_TOKEN belum di-set" } as Json };
  const headers: Record<string, string> = {
    Authorization: `Bearer ${t}`,
    Accept: "application/json",
  };
  let body: string | undefined;
  if (init?.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  const r = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
    body: body ?? init?.body,
  });
  let json: Json = {};
  try {
    json = (await r.json()) as Json;
  } catch {
    json = {};
  }
  return { ok: r.ok, status: r.status, json };
}

function platformId(service?: string): number {
  const s = String(service || "wa").toLowerCase();
  if (s === "wa" || s === "whatsapp") return 1;
  if (s === "tg" || s === "telegram") return 2;
  return 1;
}

function serviceCode(service?: string): string {
  const s = String(service || "wa").toLowerCase();
  if (s === "whatsapp") return "wa";
  if (s === "telegram") return "tg";
  return s || "wa";
}

let countriesCache: { at: number; map: Map<number, { name: string; prefix?: string; emoji?: string; code?: string }> } | null = null;

async function loadCountriesMap() {
  if (countriesCache && Date.now() - countriesCache.at < 300_000) return countriesCache.map;
  const r = await api("/v1/catalog/countries");
  const map = new Map<number, { name: string; prefix?: string; emoji?: string; code?: string }>();
  if (r.ok && Array.isArray(r.json.data)) {
    for (const c of r.json.data as Json[]) {
      const id = Number(c.id);
      if (!Number.isFinite(id)) continue;
      map.set(id, {
        name: String(c.name || `Country ${id}`),
        prefix: c.phone_code != null ? String(c.phone_code) : undefined,
        emoji: c.emoji ? String(c.emoji) : undefined,
        code: c.code ? String(c.code) : undefined,
      });
    }
  }
  if (!map.has(7)) map.set(7, { name: "Indonesia", prefix: "62", emoji: "🇮🇩", code: "ID" });
  countriesCache = { at: Date.now(), map };
  return map;
}

const productsCache = new Map<string, { at: number; products: Json[] }>();

async function fetchAllProducts(platform: number, countryId?: number) {
  const cacheKey = `${platform}:${countryId ?? "all"}`;
  const hit = productsCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 60_000) return { ok: true as const, products: hit.products };

  const products: Json[] = [];
  for (let page = 1; page <= 20; page++) {
    let path = `/v1/catalog/products?platform_id=${platform}&page=${page}&limit=1000&sort=price_asc`;
    if (countryId) path += `&country_id=${countryId}`;
    const r = await api(path);
    if (!r.ok) {
      if (page === 1) return { ok: false as const, error: errMsg(r.json) };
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
  return { ok: true as const, products };
}

export async function getOperators(countryId: number, service?: string) {
  const plat = platformId(service);
  const r = await api(`/v1/catalog/operators?country_id=${countryId}&platform_id=${plat}`);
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
  const r = await api("/v1/balance");
  if (!r.ok) {
    const r2 = await api("/v1/account/balance");
    if (!r2.ok) return { success: false as const, error: errMsg(r.json) };
    const data = (r2.json.data || r2.json) as Json;
    return { success: true as const, data: { balance: Number(data.balance ?? data.amount ?? 0) } };
  }
  const data = (r.json.data || r.json) as Json;
  return { success: true as const, data: { balance: Number(data.balance ?? data.amount ?? 0) } };
}

export async function getServices() {
  const r = await api("/v1/catalog/services");
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };
  const list = Array.isArray(r.json.data) ? (r.json.data as Json[]) : [];
  return {
    success: true as const,
    data: list.map((s) => ({
      code: String(s.code || s.id || ""),
      name: String(s.name || ""),
      id: Number(s.id || 0) || undefined,
    })),
  };
}

export async function getCountries() {
  const map = await loadCountriesMap();
  return {
    success: true as const,
    data: Array.from(map.entries()).map(([id, c]) => ({
      id,
      name: c.name,
      dial: c.prefix ? `+${c.prefix}` : "",
      emoji: c.emoji || "",
      iso: c.code || "",
    })),
  };
}

export type PriceRow = {
  countryId: number;
  countryName: string;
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
  score?: number;
};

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
      operator_id?: number | null;
      operator_name?: string;
      score?: number;
    }[];
  }[] = [];

  for (const [cid, products] of byCountry) {
    const meta = cmap.get(cid);
    const countryName = meta?.name || `Country ${cid}`;
    const dial = meta?.prefix ? `+${meta.prefix}` : "";
    const emoji = meta?.emoji || "";
    const iso = meta?.code || "";

    const pool = products;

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
      const sell = applyMarkup(costIdr, undefined, cid, isExpress ? "s1" : "s2");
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
          operator_id: p.operator_id == null ? null : Number(p.operator_id),
          operator_name: p.operator_name ? String(p.operator_name) : undefined,
          score,
        });
      }
    }

    const tiersByPrice = Array.from(tierMap.values()).sort((a, b) => a.costIdr - b.costIdr);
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
      operator_mode: "all",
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
  let productId = opts.productId;
  let catalogProductId = opts.catalogProductId;
  const maxPrice = opts.maxPrice || opts.estimatePrice;

  if (!productId && opts.providerId && /^\d+$/.test(String(opts.providerId))) {
    productId = Number(opts.providerId);
  }

  // Auto-resolve: frontend kadang tidak kirim product_id → ambil produk termurah berstok
  if (!productId && !catalogProductId) {
    const cid = Number(opts.country || 0);
    const plat = platformId(opts.service);
    if (Number.isFinite(cid) && cid > 0) {
      try {
        const fetched = await fetchAllProducts(plat, cid);
        if (fetched.ok && fetched.products.length) {
          const isExpress = opts.server === "s1";
          const minCost = isExpress ? HEMAT_MAX_IDR + 1 : 1;
          const maxCost = isExpress ? 0 : HEMAT_MAX_IDR;
          const candidates = fetched.products
            .filter((p) => {
              if (p.active === false) return false;
              const price = Number(p.price ?? 0);
              const avail = Number(p.available ?? 0);
              if (!Number.isFinite(price) || price <= 0 || avail <= 0) return false;
              if (price < minCost) return false;
              if (maxCost > 0 && price > maxCost) return false;
              return true;
            })
            .sort((a, b) => Number(a.price) - Number(b.price));
          const pick = candidates[0];
          if (pick) {
            const pid = Number(pick.id ?? 0);
            const cpid = Number(pick.catalog_product_id ?? 0);
            if (pid > 0) productId = pid;
            else if (cpid > 0) catalogProductId = cpid;
          }
        }
      } catch (e) {
        console.error("[smscode.getNumber] auto-resolve", e);
      }
    }
  }

  const body: Json = { quantity: 1 };
  if (productId) {
    body.product_id = productId;
  } else if (catalogProductId) {
    body.catalog_product_id = catalogProductId;
    if (maxPrice) body.max_price = String(Math.ceil(maxPrice));
    body.policy = "cheapest";
  } else {
    return {
      success: false as const,
      error: "Produk tidak tersedia untuk negara ini. Coba operator/harga lain.",
    };
  }

  const headers: Record<string, string> = {};
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;

  const r = await api("/v1/orders/create", { method: "POST", json: body, headers });
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };

  const data = r.json.data as Json;
  const orders = Array.isArray(data?.orders)
    ? (data.orders as Json[])
    : Array.isArray(r.json.orders)
      ? (r.json.orders as Json[])
      : [];
  const order = (orders[0] || data || r.json) as Json;
  const id = order.id ?? order.order_id;
  const phone = order.phone_number || order.phone || order.number;
  if (!id || !phone) {
    return { success: false as const, error: "Respon SMSCode tidak lengkap (phone/id kosong)" };
  }
  return {
    success: true as const,
    data: {
      id: String(id),
      activation_id: String(id),
      phone: String(phone),
      operator_name: order.operator_name ? String(order.operator_name) : undefined,
      price: Number(order.price ?? opts.estimatePrice ?? 0),
      sell_price: Number(opts.estimatePrice ?? order.price ?? 0),
      supplier: "smscode",
    },
  };
}

export async function getStatus(id: string | number) {
  const r = await api(`/v1/orders/${id}`);
  if (!r.ok) return { success: false as const, error: errMsg(r.json) };
  const d = (r.json.data || r.json) as Json;
  const raw = String(d.status || "").toUpperCase();
  const otp =
    d.otp_code != null && String(d.otp_code).trim()
      ? String(d.otp_code)
      : d.sms
        ? String(d.sms)
        : undefined;
  let status = raw;
  if (raw === "ACTIVE") status = "WAIT_CODE";
  else if (raw === "OTP_RECEIVED" || raw === "COMPLETED") status = otp ? "OK" : "WAIT_CODE";
  else if (raw === "CANCELED" || raw === "CANCELLED") status = "CANCEL";
  else if (raw === "EXPIRED") status = "EXPIRED";
  else if (otp) status = "OK";
  return {
    success: true as const,
    data: {
      id: String(d.id ?? id),
      status,
      raw_status: raw,
      otp,
      phone: d.phone_number ? String(d.phone_number) : undefined,
    },
  };
}

export async function cancelActivation(id: string | number) {
  // OpenAPI: POST /v1/orders/cancel  body: { id: number }
  const orderId = Number(id);
  if (!Number.isFinite(orderId) || orderId <= 0) {
    return { success: false as const, error: "ID order tidak valid" };
  }
  const r = await api(`/v1/orders/cancel`, {
    method: "POST",
    json: { id: orderId },
  });
  if (!r.ok) {
    const msg = errMsg(r.json);
    const code = String(
      (r.json?.error as { code?: string } | undefined)?.code ||
        (r.json as { code?: string })?.code ||
        ""
    ).toUpperCase();
    if (
      code === "CANCEL_TOO_EARLY" ||
      /too.?early|cancel.?too|5\s*min|minimum.?cancel/i.test(msg)
    ) {
      return { success: false as const, error: "Tunggu 5 menit untuk membatalkan" };
    }
    if (code === "CONFLICT" || /otp|already.?received|not.?cancelable/i.test(msg)) {
      return {
        success: false as const,
        error: "Order tidak bisa dibatalkan (OTP sudah masuk atau status tidak aktif)",
      };
    }
    if (code === "RATE_LIMIT_EXCEEDED" || /rate.?limit|daily.?cancel/i.test(msg)) {
      return { success: false as const, error: "Batas batalkan harian tercapai, coba lagi nanti" };
    }
    if (code === "PROVIDER_ERROR" || /provider/i.test(msg)) {
      return {
        success: false as const,
        error: "Provider gagal batalkan — coba lagi sebentar (order masih aktif)",
      };
    }
    return {
      success: false as const,
      error: msg && msg !== "SMSCode error" ? msg : `Gagal batalkan (HTTP ${r.status})`,
    };
  }
  return { success: true as const, data: r.json.data || {} };
}
