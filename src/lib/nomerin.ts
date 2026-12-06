/**
 * Nomerin Reseller API client (server-side only)
 * Docs: https://api.nomerin.id/docs.md
 * Used for store server=s3 (Provider Reseller Noko).
 * KHUSUS Indonesia saja — ID negara Nomerin beda dari Nokos (jangan dicampur).
 * NEVER expose NOMERIN_API_KEY to the browser.
 */

import { applyMarkup } from "./markup";
import { loadSettings } from "./settings";

const BASE = (process.env.NOMERIN_API_BASE || "https://api.nomerin.id").replace(/\/$/, "");
const API_KEY = (process.env.NOMERIN_API_KEY || "").trim();

/** Hanya Indonesia yang dijual di Provider Reseller Noko */
const INDONESIA_ONLY = true;

export type NomerinResponse<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
};

export function isConfigured(): boolean {
  return Boolean(API_KEY && API_KEY.length >= 20);
}

async function ensureSettings() {
  try {
    await loadSettings();
  } catch (e) {
    console.error("[nomerin.ensureSettings]", e);
  }
}

async function api(
  path: string,
  opts: {
    method?: "GET" | "POST";
    query?: Record<string, string | number | undefined>;
    body?: Record<string, unknown>;
    idempotencyKey?: string;
  } = {}
): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  if (!API_KEY) {
    return {
      ok: false,
      status: 0,
      json: { success: false, error: { message: "NOMERIN_API_KEY belum di-set di environment" } },
    };
  }

  const url = new URL(BASE + path);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${API_KEY}`,
  };
  if (opts.idempotencyKey) {
    headers["Idempotency-Key"] = String(opts.idempotencyKey).slice(0, 64);
  }

  const init: RequestInit = {
    method: opts.method || "GET",
    headers,
    cache: "no-store",
  };
  if (opts.method === "POST" && opts.body) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.body);
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url.toString(), { ...init, signal: ctrl.signal });
    let json: Record<string, unknown> = {};
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = { success: false, error: { message: `Invalid JSON (${res.status})` } };
    }
    return { ok: res.ok && json.success !== false, status: res.status, json };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch failed";
    if (/abort/i.test(msg)) {
      return {
        ok: false,
        status: 0,
        json: { success: false, error: { message: "Timeout koneksi ke Nomerin" } },
      };
    }
    return {
      ok: false,
      status: 0,
      json: { success: false, error: { message: msg } },
    };
  } finally {
    clearTimeout(timer);
  }
}

function errMsg(json: Record<string, unknown>, fallback = "Gagal Nomerin"): string {
  const e = json.error;
  if (typeof e === "string") return e;
  if (e && typeof e === "object") {
    const o = e as { message?: string; code?: string };
    return o.message || o.code || fallback;
  }
  return fallback;
}

let servicesCache: { at: number; data: { id: number; code: string; name: string }[] } | null =
  null;
const CACHE_MS = 5 * 60 * 1000;

function normalizeCode(c: string): string {
  const x = String(c || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (x === "wa" || x === "whatsapp" || x === "wabusiness") return "whatsapp";
  if (x === "tg" || x === "telegram") return "telegram";
  if (x === "ig" || x === "instagram") return "instagram";
  if (x === "fb" || x === "facebook") return "facebook";
  if (x === "go" || x === "google") return "google";
  if (x === "line") return "line";
  if (x === "discord") return "discord";
  if (x === "twitter" || x === "x") return "twitter";
  return x;
}

function toStoreCode(c: string): string {
  const n = normalizeCode(c);
  if (n === "whatsapp") return "wa";
  if (n === "telegram") return "tg";
  if (n === "instagram") return "ig";
  if (n === "facebook") return "fb";
  if (n === "google") return "go";
  return n;
}

/** Deteksi baris negara Indonesia dari respon Nomerin (id/nama/prefix). */
function isIndonesiaCountry(c: {
  id?: number;
  name?: string;
  prefix?: string;
  code?: string;
}): boolean {
  const name = String(c.name || "").toLowerCase();
  const prefix = String(c.prefix || c.code || "").replace(/\D/g, "");
  if (prefix === "62") return true;
  if (/indonesia|indo\b/.test(name)) return true;
  // Di Nomerin, Indonesia = id 1 (JANGAN samakan dengan id Nokos)
  if (Number(c.id) === 1 && (!name || /indo|indonesia|^$/.test(name))) return true;
  return false;
}

function filterIndonesiaOnly<
  T extends { id?: number; name?: string; prefix?: string; code?: string }
>(list: T[]): T[] {
  if (!INDONESIA_ONLY) return list;
  const indo = list.filter(isIndonesiaCountry);
  return indo.length ? indo : list.filter((c) => Number(c.id) === 1);
}

export async function listServices(): Promise<
  NomerinResponse<{ id: number; code: string; name: string }[]>
> {
  if (servicesCache && Date.now() - servicesCache.at < CACHE_MS) {
    return { success: true, data: servicesCache.data };
  }
  const { ok, json } = await api("/v1/services");
  if (!ok) return { success: false, error: errMsg(json) };
  const raw = Array.isArray(json.data) ? json.data : [];
  const list = raw
    .map((s: { id?: number; code?: string; name?: string }) => ({
      id: Number(s.id),
      code: String(s.code || ""),
      name: String(s.name || s.code || ""),
    }))
    .filter((s) => s.id && s.code);
  list.sort((a, b) => a.name.localeCompare(b.name));
  servicesCache = { at: Date.now(), data: list };
  return { success: true, data: list };
}

export async function resolveServiceId(
  serviceCode: string
): Promise<{ id: number; code: string; name: string } | null> {
  const list = await listServices();
  if (!list.success || !list.data?.length) return null;
  const want = normalizeCode(serviceCode);
  const hit =
    list.data.find((s) => normalizeCode(s.code) === want) ||
    list.data.find((s) => normalizeCode(s.name) === want) ||
    list.data.find((s) => normalizeCode(s.code).includes(want)) ||
    list.data.find((s) => want.includes(normalizeCode(s.code)));
  return hit || null;
}

export async function getServices(): Promise<
  NomerinResponse<{ code: string; name: string }[]>
> {
  const r = await listServices();
  if (!r.success || !r.data) return { success: false, error: r.error };
  return {
    success: true,
    data: r.data.map((s) => ({ code: toStoreCode(s.code), name: s.name })),
  };
}

/** Resolve ID negara Indonesia di Nomerin (biasanya 1). */
export async function resolveIndonesiaCountryId(
  serviceCode?: string
): Promise<number | null> {
  const countries = await getCountries(serviceCode || "whatsapp");
  if (!countries.success || !countries.data?.length) return 1; // fallback Nomerin Indo
  return Number(countries.data[0].id) || 1;
}

export async function getCountries(
  serviceCode?: string
): Promise<NomerinResponse<{ id: number; name: string; prefix: string }[]>> {
  const svc = await resolveServiceId(serviceCode || "whatsapp");
  if (!svc) return { success: false, error: "Layanan tidak ditemukan di Nomerin" };
  const { ok, json } = await api("/v1/countries", {
    query: { service_id: svc.id },
  });
  if (!ok) return { success: false, error: errMsg(json) };
  const raw = Array.isArray(json.data) ? json.data : [];
  let list = raw.map(
    (c: { id?: number; code?: string; name?: string; min_price?: number }) => ({
      id: Number(c.id),
      name: String(c.name || ""),
      prefix: String(c.code || ""),
    })
  );
  list = filterIndonesiaOnly(list);
  // Pastikan nama jelas
  list = list.map((c) => ({
    ...c,
    name: c.name && !/^\s*$/.test(c.name) ? c.name : "Indonesia",
    prefix: c.prefix && c.prefix !== "-" ? c.prefix : "62",
  }));
  return { success: true, data: list };
}

export type PriceRow = {
  countryId: number;
  service: string;
  costUsd: number;
  count: number;
  costIdr: number;
  priceIdr: number;
  countryName?: string;
};

export async function getPrices(
  service?: string,
  country?: number
): Promise<
  NomerinResponse<{
    rows: PriceRow[];
    markup: number;
    store_markup_pct: number;
    usd_idr_rate: number;
  }>
> {
  await ensureSettings();
  const svc = await resolveServiceId(service || "whatsapp");
  if (!svc) return { success: false, error: "Layanan tidak ditemukan di Nomerin" };

  const { ok, json } = await api("/v1/countries", {
    query: { service_id: svc.id },
  });
  if (!ok) return { success: false, error: errMsg(json) };
  const raw = Array.isArray(json.data) ? json.data : [];
  const storeSvc = toStoreCode(service || svc.code);

  const rows: PriceRow[] = [];
  for (const c of raw as {
    id?: number;
    name?: string;
    code?: string;
    min_price?: number;
    max_price?: number;
    low_stock?: boolean;
    offers?: number;
  }[]) {
    if (INDONESIA_ONLY && !isIndonesiaCountry(c)) continue;
    const countryId = Number(c.id);
    if (country != null && countryId !== Number(country)) continue;
    const costIdr = Math.round(Number(c.min_price ?? c.max_price ?? 0));
    if (!costIdr) continue;
    rows.push({
      countryId,
      service: storeSvc,
      costUsd: 0,
      count: c.low_stock ? 3 : Math.max(1, Number(c.offers || 5)),
      costIdr,
      priceIdr: applyMarkup(costIdr, undefined, countryId, "s3"),
      countryName: String(c.name || "Indonesia"),
    });
  }

  return {
    success: true,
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
  estimatePrice?: number;
  idempotencyKey?: string;
}) {
  await ensureSettings();
  const svc = await resolveServiceId(opts.service);
  if (!svc) return { success: false, error: "Layanan tidak ditemukan di Nomerin" };

  // Kunci ke Indonesia — tolak country id asing (mencegah tertukar dengan id Nokos)
  const indoId = await resolveIndonesiaCountryId(opts.service);
  let countryId = Number(opts.country ?? indoId ?? 1);
  if (INDONESIA_ONLY) {
    if (indoId != null && countryId !== indoId) {
      // UI kadang kirim id Nokos (mis. 6) — paksa ke id Nomerin Indonesia
      countryId = indoId;
    }
  }

  const offersRes = await api("/v1/offers", {
    query: { service_id: svc.id, country_id: countryId },
  });
  if (!offersRes.ok) {
    return { success: false, error: errMsg(offersRes.json, "Gagal ambil harga Nomerin") };
  }
  const data = (offersRes.json.data || {}) as {
    offers?: { price?: number; label?: string; low_stock?: boolean }[];
  };
  const offers = Array.isArray(data.offers) ? data.offers : [];
  if (!offers.length) {
    return { success: false, error: "Stok / harga Nomerin kosong untuk Indonesia" };
  }
  const prices = offers
    .map((o) => Math.round(Number(o.price || 0)))
    .filter((p) => p > 0)
    .sort((a, b) => a - b);
  const est = Math.round(Number(opts.estimatePrice || 0));
  let pick = prices[0];
  if (est > 0) {
    const under = prices.filter((p) => p <= est);
    pick = under.length ? under[under.length - 1] : prices[0];
  }

  const { ok, json } = await api("/v1/orders", {
    method: "POST",
    body: {
      service_id: svc.id,
      country_id: countryId,
      price: pick,
      external_id: opts.idempotencyKey
        ? String(opts.idempotencyKey).slice(0, 64)
        : undefined,
    },
    idempotencyKey: opts.idempotencyKey,
  });

  if (!ok) return { success: false, error: errMsg(json, "Gagal order Nomerin") };

  const o = (json.data || {}) as {
    id?: number;
    number?: string;
    price?: number;
    status?: string;
    expires_at?: string;
  };

  const costPrice = Math.round(Number(o.price ?? pick));
  const sell = applyMarkup(costPrice, undefined, countryId, "s3");
  const phone = String(o.number || "")
    .replace(/^\+/, "")
    .replace(/\s+/g, "");

  // Validasi kasar: nomor Indonesia biasanya 62…
  if (phone && !phone.startsWith("62") && phone.length >= 10) {
    console.warn("[nomerin.getNumber] nomor tidak diawali 62:", phone, "country", countryId);
  }

  return {
    success: true,
    data: {
      activation_id: Number(o.id || 0),
      phone,
      price: costPrice,
      cost_price: costPrice,
      sell_price: sell,
      profit: sell - costPrice,
      expires_at: String(o.expires_at || ""),
      supplier: "nomerin",
      status: String(o.status || "processing"),
      country_id: countryId,
      country_name: "Indonesia",
    },
  };
}

function mapStatus(st: string): string {
  const s = String(st || "").toLowerCase();
  if (s === "success") return "STATUS_OK";
  if (s === "waiting_otp" || s === "processing") return "STATUS_WAIT_CODE";
  if (s === "refunded") return "STATUS_CANCEL";
  if (s === "failed") return "STATUS_CANCEL";
  return "STATUS_WAIT_CODE";
}

export async function getStatus(id: number | string) {
  const { ok, json } = await api(`/v1/orders/${encodeURIComponent(String(id))}`);
  if (!ok) return { success: false, error: errMsg(json) };
  const o = (json.data || {}) as {
    status?: string;
    otp_code?: string | null;
    otp_codes?: string[];
    number?: string | null;
  };
  const code =
    (o.otp_code && String(o.otp_code)) ||
    (Array.isArray(o.otp_codes) && o.otp_codes[0] ? String(o.otp_codes[0]) : "") ||
    "";
  return {
    success: true,
    data: {
      status: mapStatus(String(o.status || "")),
      code: code || undefined,
      otp: code || undefined,
      sms: undefined as string | undefined,
      phone: o.number
        ? String(o.number).replace(/^\+/, "").replace(/\s+/g, "")
        : undefined,
    },
  };
}

export async function cancelActivation(id: number | string) {
  const { ok, json } = await api(`/v1/orders/${encodeURIComponent(String(id))}/cancel`, {
    method: "POST",
    body: {},
  });
  if (!ok) return { success: false, error: errMsg(json, "Gagal batalkan order Nomerin") };
  return { success: true, data: json.data ?? json };
}

export async function getBalance(): Promise<
  NomerinResponse<{ balance: number }>
> {
  const { ok, json } = await api("/v1/balance");
  if (!ok) return { success: false, error: errMsg(json) };
  const d = (json.data || {}) as { balance?: number };
  return { success: true, data: { balance: Number(d.balance || 0) } };
}
