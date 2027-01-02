import { applyMarkup } from "./markup";

/**
 * SMSCode.gg client — aligned to OpenAPI 3.1
 * Base: https://api.smscode.gg
 *
 * Server mapping (consistent across storefront & admin console):
 *   s1 = Provider Hemat (semua tier berstok, mulai termurah)
 *   s2 = Provider Express (prioritas tier di atas HEMAT_MAX_IDR / stok tinggi)
 *
 * Order:
 *   - Tier spesifik → product_id
 *   - Auto Any → catalog_product_id + max_price + policy:cheapest
 *   - Jika product_id kosong → auto-resolve produk berstok dari katalog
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

async function api(path: string, init?: RequestInit & { json?: unknown; timeoutMs?: number }) {
  const t = token();
  if (!t) {
    return {
      ok: false as const,
      status: 0,
      json: { error: "SMSCODE_API_TOKEN belum di-set" } as Json,
    };
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${t}`,
    Accept: "application/json",
  };
  let body: string | undefined;
  if (init?.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.json);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init?.timeoutMs ?? 18_000);
  try {
    const r = await fetch(`${BASE}${path}`, {
      ...init,
      signal: ctrl.signal,
      cache: "no-store",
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
  } catch (e) {
    const msg =
      e instanceof Error
        ? e.name === "AbortError"
          ? "Timeout koneksi ke supplier SMSCode"
          : e.message
        : "fetch failed";
    return { ok: false as const, status: 0, json: { error: msg } as Json };
  } finally {
    clearTimeout(timer);
  }
}

/** Static fallback IDs for the top SMSCode platforms in case /v1/catalog/services is unreachable. */
const FALLBACK_PLATFORM_IDS: Record<string, number> = {
  wa: 1,
  whatsapp: 1,
  tg: 2,
  telegram: 2,
  ig: 3,
  instagram: 3,
  "instagram-threads": 3,
  fb: 4,
  facebook: 4,
  go: 5,
  google: 5,
  gmail: 5,
  "google-youtube-gmail": 5,
  tw: 6,
  twitter: 6,
  x: 6,
  lf: 7,
  tiktok: 7,
  "tiktok-douyin": 7,
  ds: 8,
  discord: 8,
  am: 9,
  amazon: 9,
  ms: 11,
  microsoft: 11,
  ap: 12,
  apple: 12,
  sn: 13,
  snapchat: 13,
  nf: 16,
  netflix: 16,
  oa: 20,
  openai: 20,
  chatgpt: 20,
  sp: 207,
  spotify: 207,
};

/** Short storefront codes → preferred SMSCode service code / search keyword */
const SERVICE_ALIASES: Record<string, string[]> = {
  wa: ["whatsapp"],
  tg: ["telegram"],
  go: ["google-youtube-gmail", "google", "gmail"],
  gmail: ["google-youtube-gmail", "google"],
  oa: ["openai", "chatgpt"],
  chatgpt: ["openai"],
  ig: ["instagram-threads", "instagram"],
  lf: ["tiktok-douyin", "tiktok"],
  tiktok: ["tiktok-douyin", "tiktok"],
  sh: ["shopee"],
  ds: ["discord"],
  fb: ["facebook"],
  nf: ["netflix"],
  tw: ["twitter"],
  x: ["twitter"],
  tk: ["tokopedia"],
  ms: ["microsoft"],
  oi: ["tinder"],
  ln: ["line", "line-messenger"],
  wc: ["wechat"],
  sn: ["snapchat"],
  rb: ["roblox"],
  gr: ["grab"],
  gj: ["gojek"],
  dn: ["dana"],
  ov: ["ovo"],
  lz: ["lazada"],
  bl: ["blibli"],
};

export type SmscodeService = {
  id: number;
  code: string;
  name: string;
};

let servicesCatalogCache: { at: number; list: SmscodeService[] } | null = null;

async function loadServicesCatalog(): Promise<SmscodeService[]> {
  if (servicesCatalogCache && Date.now() - servicesCatalogCache.at < 300_000) {
    return servicesCatalogCache.list;
  }
  const r = await api("/v1/catalog/services");
  if (!r.ok || !Array.isArray(r.json.data)) {
    return servicesCatalogCache?.list || [];
  }
  const list: SmscodeService[] = [];
  for (const s of r.json.data as Json[]) {
    const id = Number(s.id ?? 0);
    const code = String(s.code || s.id || "").trim();
    const name = String(s.name || code).trim();
    if (Number.isFinite(id) && id > 0 && code) {
      list.push({ id, code, name });
    }
  }
  if (list.length > 0) {
    servicesCatalogCache = { at: Date.now(), list };
  }
  return list;
}

function normSvcKey(v: string): string {
  return String(v || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");
}

/** Resolve any storefront code / SMSCode slug / service name / numeric id → { id, code, name } */
export async function resolvePlatform(
  service?: string
): Promise<{ ok: true; id: number; code: string; name: string } | { ok: false; error: string }> {
  const raw = String(service || "wa").trim().toLowerCase();
  if (!raw) return { ok: true, id: 1, code: "whatsapp", name: "WhatsApp" };

  if (/^\d+$/.test(raw)) {
    const numId = Number(raw);
    const list = await loadServicesCatalog();
    const hit = list.find((s) => s.id === numId);
    if (hit) return { ok: true, ...hit };
    if (numId > 0) return { ok: true, id: numId, code: raw, name: raw };
  }

  const list = await loadServicesCatalog();
  const candidates = [raw, ...(SERVICE_ALIASES[raw] || [])];

  if (list.length > 0) {
    // 1) Exact code match
    for (const cand of candidates) {
      const hit = list.find((s) => s.code.toLowerCase() === cand);
      if (hit) return { ok: true, ...hit };
    }
    // 2) Normalized exact code or name match
    for (const cand of candidates) {
      const nk = normSvcKey(cand);
      if (!nk) continue;
      const hit = list.find((s) => normSvcKey(s.code) === nk || normSvcKey(s.name) === nk);
      if (hit) return { ok: true, ...hit };
    }
    // 3) Token / prefix match (e.g. "shopee" matching "shopee-id" or "Shopee")
    for (const cand of candidates) {
      const nk = normSvcKey(cand);
      if (nk.length < 3) continue;
      const hit = list.find(
        (s) =>
          s.code.toLowerCase().split(/[-_\s/]+/).includes(cand) ||
          s.name.toLowerCase().split(/[-_\s/()]+/).includes(cand) ||
          normSvcKey(s.code).startsWith(nk) ||
          normSvcKey(s.name).startsWith(nk)
      );
      if (hit) return { ok: true, ...hit };
    }
  }

  if (FALLBACK_PLATFORM_IDS[raw]) {
    return { ok: true, id: FALLBACK_PLATFORM_IDS[raw], code: raw, name: raw };
  }

  return {
    ok: false,
    error: `Layanan "${service}" tidak ditemukan di katalog supplier.`,
  };
}

let countriesCache: {
  at: number;
  map: Map<number, { name: string; prefix?: string; emoji?: string; code?: string }>;
} | null = null;

async function loadCountriesMap() {
  if (countriesCache && Date.now() - countriesCache.at < 300_000) return countriesCache.map;
  const r = await api("/v1/catalog/countries");
  const map = new Map<number, { name: string; prefix?: string; emoji?: string; code?: string }>();
  if (r.ok && Array.isArray(r.json.data)) {
    for (const c of r.json.data as Json[]) {
      const id = Number(c.id);
      if (!Number.isFinite(id)) continue;
      const dialRaw = c.phone_code ?? c.dial_code ?? c.prefix ?? "";
      const cleanDial = String(dialRaw || "").replace(/^\+/, "").trim();
      map.set(id, {
        name: String(c.name || `Country ${id}`),
        prefix: cleanDial || undefined,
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
  const plat = await resolvePlatform(service);
  if (!plat.ok) return { success: false as const, error: plat.error };
  const r = await api(`/v1/catalog/operators?country_id=${countryId}&platform_id=${plat.id}`);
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
  const list = await loadServicesCatalog();
  if (!list.length) {
    const r = await api("/v1/catalog/services");
    if (!r.ok) return { success: false as const, error: errMsg(r.json) };
    const raw = Array.isArray(r.json.data) ? (r.json.data as Json[]) : [];
    return {
      success: true as const,
      data: raw.map((s) => ({
        code: String(s.code || s.id || ""),
        name: String(s.name || ""),
        id: Number(s.id || 0) || undefined,
      })),
    };
  }
  return {
    success: true as const,
    data: list.map((s) => ({
      code: s.code,
      name: s.name,
      id: s.id,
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
      prefix: c.prefix ? `+${c.prefix}` : "",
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
  stock: number;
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

/**
 * Filter country products according to storefront server choice:
 * - s1 (Provider Hemat): all active in-stock products (cheapest first)
 * - s2 (Provider Express): prefer premium tiers (cost > HEMAT_MAX_IDR); fallback to all in-stock
 *   for countries that only have lower-cost products so no country disappears.
 */
function selectPoolForServer(products: Json[], isExpress: boolean): Json[] {
  const inStock = products.filter((p) => {
    if (p.active === false) return false;
    const price = Number(p.price ?? 0);
    const avail = Number(p.available ?? 0);
    return Number.isFinite(price) && price > 0 && Number.isFinite(avail) && avail > 0;
  });
  if (!isExpress) return inStock;
  const expressPool = inStock.filter((p) => Number(p.price ?? 0) > HEMAT_MAX_IDR);
  return expressPool.length > 0 ? expressPool : inStock;
}

const MAX_TIERS_PER_COUNTRY = 12;

export async function getPrices(
  service?: string,
  country?: number,
  max?: number,
  server?: "s1" | "s2"
) {
  const resolved = await resolvePlatform(service);
  if (!resolved.ok) {
    return { success: false as const, error: resolved.error };
  }

  const reqSvc = String(service || resolved.code || "wa").trim();
  const markupServer: "s1" | "s2" = server === "s2" ? "s2" : "s1";
  const isExpress = markupServer === "s2";

  const [cmap, fetched] = await Promise.all([
    loadCountriesMap(),
    fetchAllProducts(resolved.id, country),
  ]);
  if (!fetched.ok) return { success: false as const, error: fetched.error };

  const byCountry = new Map<number, Json[]>();
  for (const p of fetched.products) {
    if (p.active === false) continue;
    const cid = Number(p.country_id);
    if (!Number.isFinite(cid)) continue;
    if (country != null && cid !== Number(country)) continue;
    const price = Number(p.price ?? 0);
    const avail = Number(p.available ?? 0);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(avail) || avail <= 0) continue;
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
  }[] = [];

  for (const [cid, allProducts] of byCountry) {
    const pool = selectPoolForServer(allProducts, isExpress);
    if (!pool.length) continue;

    const meta = cmap.get(cid);
    const countryName = meta?.name || `Country ${cid}`;
    const dial = meta?.prefix ? `+${meta.prefix}` : "";
    const emoji = meta?.emoji || "";
    const iso = meta?.code || "";

    // Deduplicate by sell price + operator, keeping highest available stock
    const dedup = new Map<
      string,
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
      if (avail <= 0) continue;
      const sell = applyMarkup(costIdr, undefined, cid, markupServer);
      if (max && max > 0 && sell > max) continue;
      const pid = Number(p.id ?? 0);
      const opId = p.operator_id == null ? null : Number(p.operator_id);
      const key = `${sell}:${opId ?? "any"}`;
      const score = tierScore(costIdr, avail);
      const prev = dedup.get(key);
      if (!prev || avail > prev.count) {
        dedup.set(key, {
          priceIdr: sell,
          costIdr,
          count: avail,
          catalog_product_id: Number(p.catalog_product_id ?? 0) || undefined,
          product_id: pid || undefined,
          provider_id: pid ? String(pid) : "",
          operator_id: opId,
          operator_name: p.operator_name ? String(p.operator_name) : undefined,
          score,
        });
      }
    }

    const sortedTiers = Array.from(dedup.values()).sort((a, b) =>
      isExpress ? b.score - a.score || a.priceIdr - b.priceIdr : a.priceIdr - b.priceIdr || b.count - a.count
    );
    if (!sortedTiers.length) continue;

    const pickedTiers = sortedTiers
      .slice(0, MAX_TIERS_PER_COUNTRY)
      .sort((a, b) => a.priceIdr - b.priceIdr);

    const totalStock = sortedTiers.reduce((s, t) => s + t.count, 0);
    const minPriceIdr = pickedTiers[0]?.priceIdr || 0;

    countries.push({
      countryId: cid,
      countryName,
      dial,
      emoji,
      iso,
      minPriceIdr,
      totalStock,
      tierCount: pickedTiers.length,
      soldOut: totalStock <= 0,
    });

    for (const t of pickedTiers) {
      rows.push({
        countryId: cid,
        countryName,
        service: reqSvc,
        costUsd: 0,
        count: t.count,
        stock: t.count,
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
      platform_id: resolved.id,
      service_name: resolved.name,
    },
  };
}

export type ResolvedQuote = {
  platformId: number;
  serviceName: string;
  countryId: number;
  countryName: string;
  productId?: number;
  catalogProductId?: number;
  costIdr: number;
  sellPrice: number;
};

/**
 * Resolve authoritative product & sell price from SMSCode catalog BEFORE debiting/ordering.
 * Prevents client-side price tampering (e.g. estimate_price: 0) and guarantees exact tier purchase.
 */
export async function resolveProductQuote(opts: {
  service: string;
  country?: number;
  productId?: number;
  catalogProductId?: number;
  providerId?: string;
  server?: "s1" | "s2";
}): Promise<{ ok: true; quote: ResolvedQuote } | { ok: false; error: string }> {
  const resolved = await resolvePlatform(opts.service);
  if (!resolved.ok) return { ok: false, error: resolved.error };

  const cid = Number(opts.country || 7);
  if (!Number.isFinite(cid) || cid <= 0) {
    return { ok: false, error: "Negara tidak valid" };
  }

  const markupServer: "s1" | "s2" = opts.server === "s2" ? "s2" : "s1";
  const isExpress = markupServer === "s2";

  let wantPid = opts.productId && opts.productId > 0 ? Number(opts.productId) : undefined;
  if (!wantPid && opts.providerId && /^\d+$/.test(String(opts.providerId))) {
    wantPid = Number(opts.providerId);
  }
  const wantCpid =
    opts.catalogProductId && opts.catalogProductId > 0 ? Number(opts.catalogProductId) : undefined;

  const [cmap, fetched] = await Promise.all([
    loadCountriesMap(),
    fetchAllProducts(resolved.id, cid),
  ]);
  if (!fetched.ok) return { ok: false, error: fetched.error };

  const countryName = cmap.get(cid)?.name || `Country ${cid}`;
  const activeProducts = fetched.products.filter((p) => {
    if (p.active === false) return false;
    const price = Number(p.price ?? 0);
    return Number.isFinite(price) && price > 0;
  });

  let pick: Json | undefined;
  if (wantPid) {
    pick = activeProducts.find((p) => Number(p.id) === wantPid);
    if (pick && Number(pick.available ?? 0) <= 0) {
      return {
        ok: false,
        error: "Stok tier harga ini baru saja habis. Pilih tier atau negara lain.",
      };
    }
  }
  if (!pick && wantCpid) {
    const cands = activeProducts
      .filter((p) => Number(p.catalog_product_id) === wantCpid && Number(p.available ?? 0) > 0)
      .sort((a, b) => Number(a.price) - Number(b.price));
    pick = cands[0];
  }
  if (!pick) {
    const pool = selectPoolForServer(activeProducts, isExpress);
    pool.sort((a, b) =>
      isExpress
        ? tierScore(Number(b.price), Number(b.available)) -
            tierScore(Number(a.price), Number(a.available))
        : Number(a.price) - Number(b.price)
    );
    pick = pool[0];
  }

  if (!pick) {
    return {
      ok: false,
      error: "Stok nomor sedang habis untuk layanan & negara ini. Coba negara lain.",
    };
  }

  const costIdr = Math.ceil(Number(pick.price));
  const sellPrice = applyMarkup(costIdr, undefined, cid, markupServer);
  if (sellPrice <= 0) {
    return { ok: false, error: "Harga produk tidak valid" };
  }

  return {
    ok: true,
    quote: {
      platformId: resolved.id,
      serviceName: resolved.name,
      countryId: cid,
      countryName,
      productId: Number(pick.id || 0) || wantPid,
      catalogProductId: Number(pick.catalog_product_id || 0) || wantCpid,
      costIdr,
      sellPrice,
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
  const markupServer: "s1" | "s2" = opts.server === "s2" ? "s2" : "s1";
  const cid = Number(opts.country || 7);

  let productId = opts.productId && opts.productId > 0 ? Number(opts.productId) : undefined;
  let catalogProductId =
    opts.catalogProductId && opts.catalogProductId > 0 ? Number(opts.catalogProductId) : undefined;

  if (!productId && opts.providerId && /^\d+$/.test(String(opts.providerId))) {
    productId = Number(opts.providerId);
  }

  let resolvedQuote: ResolvedQuote | undefined;
  if (!productId && !catalogProductId) {
    const q = await resolveProductQuote({
      service: opts.service,
      country: cid,
      productId,
      catalogProductId,
      providerId: opts.providerId,
      server: markupServer,
    });
    if (!q.ok) return { success: false as const, error: q.error };
    resolvedQuote = q.quote;
    productId = q.quote.productId;
    catalogProductId = q.quote.catalogProductId;
  }

  const body: Json = { quantity: 1 };
  if (productId) {
    body.product_id = productId;
  } else if (catalogProductId) {
    body.catalog_product_id = catalogProductId;
    const maxCost = resolvedQuote?.costIdr || opts.maxPrice || opts.estimatePrice;
    if (maxCost && maxCost > 0) body.max_price = String(Math.ceil(maxCost));
    body.policy = "cheapest";
  } else {
    return {
      success: false as const,
      error: "Produk tidak tersedia untuk negara ini. Coba negara/tier lain.",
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

  const rawCost = Number(order.price ?? resolvedQuote?.costIdr ?? 0);
  const costIdr = Number.isFinite(rawCost) && rawCost > 0 ? Math.ceil(rawCost) : 0;
  const sellPrice =
    costIdr > 0
      ? applyMarkup(costIdr, undefined, cid, markupServer)
      : Number(resolvedQuote?.sellPrice || 0);
  const expiresAt = String(
    order.expires_at ||
      order.expired_at ||
      new Date(Date.now() + 20 * 60 * 1000).toISOString()
  );

  return {
    success: true as const,
    data: {
      id: String(id),
      activation_id: String(id),
      phone: String(phone),
      operator_name: order.operator_name ? String(order.operator_name) : undefined,
      cost_price: costIdr,
      price: sellPrice,
      sell_price: sellPrice,
      expires_at: expiresAt,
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
      code: otp,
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
