/**
 * Nokos Pusat REST API — provider_1 only (harga termurah).
 * Docs: https://nokospusat.com
 * Server-side only. Jangan expose API key ke browser.
 */

import { applyMarkup } from "./markup";
import { loadSettings } from "./settings";

const BASE = (process.env.NOKOSPUSAT_API_BASE || "https://nokospusat.com").replace(/\/$/, "");
const API_KEY = process.env.NOKOSPUSAT_API_KEY || "";
const PROVIDER = "provider_1";

export type NpResponse<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
};

let servicesCache: { at: number; data: { code: string; name: string; id: string }[] } | null = null;
const CACHE_MS = 5 * 60 * 1000;

function isConfigured() {
  return Boolean(API_KEY && API_KEY.startsWith("nkp_"));
}

async function npFetch(
  path: string,
  opts: {
    method?: string;
    body?: Record<string, unknown>;
    idempotencyKey?: string;
    query?: Record<string, string | number | undefined>;
  } = {}
): Promise<{ ok: boolean; status: number; json: any }> {
  if (!isConfigured()) {
    return {
      ok: false,
      status: 0,
      json: { error: { message: "NOKOSPUSAT_API_KEY belum di-set" } },
    };
  }
  const url = new URL(BASE + path);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${API_KEY}`,
    Accept: "application/json",
  };
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
  const init: RequestInit = { method: opts.method || "GET", headers, cache: "no-store" };
  if (opts.body) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.body);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url.toString(), { ...init, signal: ctrl.signal });
    let json: any = null;
    try {
      json = await res.json();
    } catch {
      json = { error: { message: `Invalid JSON (${res.status})` } };
    }
    return { ok: res.ok, status: res.status, json };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch failed";
    return {
      ok: false,
      status: 0,
      json: { error: { message: /abort/i.test(msg) ? "Timeout Nokos Pusat" : msg } },
    };
  } finally {
    clearTimeout(timer);
  }
}

function errMsg(json: any, fallback = "Gagal Nokos Pusat"): string {
  return String(json?.error?.message || json?.error?.code || json?.message || fallback);
}

export async function getBalance(): Promise<NpResponse<{ balance: number }>> {
  const r = await npFetch("/api/v1/wallet");
  if (!r.ok) return { success: false, error: errMsg(r.json) };
  const bal = Number(r.json?.data?.balance ?? 0);
  return { success: true, data: { balance: bal } };
}

/** Map katalog Pusat → format toko (code/name) */
export async function getServices(): Promise<
  NpResponse<{ code: string; name: string; id: string }[]>
> {
  if (servicesCache && Date.now() - servicesCache.at < CACHE_MS) {
    return { success: true, data: servicesCache.data };
  }
  const r = await npFetch("/api/v1/services", { query: { page: 1, limit: 100 } });
  if (!r.ok) return { success: false, error: errMsg(r.json) };
  const rows = Array.isArray(r.json?.data) ? r.json.data : [];
  const list = rows
    .map((s: any) => ({
      id: String(s.id || ""),
      code: String(s.slug || s.id || ""),
      name: String(s.name || s.slug || ""),
    }))
    .filter((s: { id: string }) => s.id);
  list.sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name));
  servicesCache = { at: Date.now(), data: list };
  return { success: true, data: list };
}

export async function getCountries(serviceId: string): Promise<
  NpResponse<{ id: number; name: string; prefix: string; country_code: string }[]>
> {
  const r = await npFetch(`/api/v1/services/${encodeURIComponent(serviceId)}/countries`, {
    query: { provider: PROVIDER },
  });
  if (!r.ok) return { success: false, error: errMsg(r.json) };
  const rows = Array.isArray(r.json?.data) ? r.json.data : [];
  const list = rows.map((c: any) => ({
    id: Number(c.country_code) || 0,
    name: String(c.name || ""),
    prefix: "",
    country_code: String(c.country_code || ""),
  }));
  // Indonesia ke atas
  list.sort((a: { id: number; name: string }, b: { id: number; name: string }) => {
    if (a.id === 6) return -1;
    if (b.id === 6) return 1;
    return a.name.localeCompare(b.name);
  });
  return { success: true, data: list };
}

export async function getOffers(
  serviceId: string,
  countryCode: string | number = "6"
): Promise<
  NpResponse<
    {
      provider_id: string;
      server_label: string;
      price: number;
      stock: number;
      recommended: boolean;
    }[]
  >
> {
  const r = await npFetch(`/api/v1/services/${encodeURIComponent(serviceId)}/offers`, {
    query: { provider: PROVIDER, country_code: String(countryCode) },
  });
  if (!r.ok) return { success: false, error: errMsg(r.json) };
  const rows = Array.isArray(r.json?.data) ? r.json.data : [];
  const list = rows
    .map((o: any) => ({
      provider_id: String(o.provider_id || ""),
      server_label: String(o.server_label || ""),
      price: Math.round(Number(o.price) || 0),
      stock: Math.round(Number(o.stock) || 0),
      recommended: Boolean(o.recommended),
    }))
    .filter((o: { provider_id: string }) => o.provider_id)
    .sort((a: { price: number }, b: { price: number }) => a.price - b.price);
  return { success: true, data: list };
}

/** Harga termurah provider_1 untuk 1 layanan + negara */
export async function getCheapestPrice(
  serviceId: string,
  countryCode: string | number = "6"
): Promise<
  NpResponse<{
    priceIdr: number;
    costIdr: number;
    count: number;
    provider_id: string;
    server_label: string;
    quoted_price: number;
  }>
> {
  await loadSettings().catch(() => {});
  const offers = await getOffers(serviceId, countryCode);
  if (!offers.success || !offers.data?.length) {
    return { success: false, error: offers.error || "Tidak ada penawaran" };
  }
  // Ambil termurah yang masih ada stok
  const withStock = offers.data.filter((o) => o.stock > 0);
  const pick = (withStock.length ? withStock : offers.data)[0];
  const cost = pick.price;
  const sell = applyMarkup(cost, undefined, Number(countryCode) || 6);
  return {
    success: true,
    data: {
      priceIdr: sell,
      costIdr: cost,
      count: pick.stock,
      provider_id: pick.provider_id,
      server_label: pick.server_label,
      quoted_price: cost,
    },
  };
}

export async function createOrder(opts: {
  serviceId: string;
  countryCode?: string | number;
  providerId?: string;
  quotedPrice?: number;
  idempotencyKey?: string;
}): Promise<
  NpResponse<{
    order_id: string;
    activation_id: string;
    phone: string;
    price: number;
    status: string;
    cost_price: number;
    sell_price: number;
  }>
> {
  await loadSettings().catch(() => {});
  const country = String(opts.countryCode ?? "6");

  // Pastikan ada quoted_price + provider_id dari offers termurah
  let providerId = opts.providerId;
  let quoted = opts.quotedPrice;
  if (!providerId || !quoted) {
    const cheap = await getCheapestPrice(opts.serviceId, country);
    if (!cheap.success || !cheap.data) {
      return { success: false, error: cheap.error || "Gagal ambil penawaran" };
    }
    providerId = providerId || cheap.data.provider_id;
    quoted = quoted || cheap.data.quoted_price;
  }

  const body = {
    service_id: opts.serviceId,
    provider: PROVIDER,
    country_code: country,
    provider_id: providerId,
    quoted_price: Math.round(Number(quoted)),
  };

  const r = await npFetch("/api/v1/orders", {
    method: "POST",
    body,
    idempotencyKey:
      opts.idempotencyKey ||
      `np-${opts.serviceId}-${country}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  });

  if (!r.ok && r.status !== 202) {
    return { success: false, error: errMsg(r.json, "Gagal beli nomor") };
  }

  const d = r.json?.data || r.json || {};
  const orderId = String(d.id || d.order_id || "");
  const phone = String(d.phone || d.number || d.msisdn || "").replace(/^\+/, "");
  const cost = Math.round(Number(d.price || quoted || 0));
  const sell = applyMarkup(cost, undefined, Number(country) || 6);
  const status = String(d.status || "pending");

  if (!orderId) {
    return { success: false, error: "Respons order tanpa ID" };
  }

  return {
    success: true,
    data: {
      order_id: orderId,
      activation_id: orderId, // dipakai polling toko
      phone,
      price: cost,
      cost_price: cost,
      sell_price: sell,
      status,
    },
  };
}

export async function getOrder(orderId: string): Promise<
  NpResponse<{
    status: string;
    otp?: string;
    phone?: string;
    can_cancel?: boolean;
    raw_status?: string;
  }>
> {
  const r = await npFetch(`/api/v1/orders/${encodeURIComponent(orderId)}`);
  if (!r.ok) return { success: false, error: errMsg(r.json) };
  const d = r.json?.data || {};
  const raw = String(d.status || "");
  const otp = d.otp ? String(d.otp) : undefined;
  let status = "STATUS_WAIT_CODE";
  if (otp || raw === "completed") status = "STATUS_OK";
  else if (raw === "cancelled" || raw === "expired") status = "STATUS_CANCEL";
  else if (raw === "pending" || raw === "awaiting_otp") status = "STATUS_WAIT_CODE";

  return {
    success: true,
    data: {
      status,
      otp,
      phone: d.phone ? String(d.phone).replace(/^\+/, "") : undefined,
      can_cancel: Boolean(d.can_cancel),
      raw_status: raw,
    },
  };
}

export async function cancelOrder(orderId: string): Promise<NpResponse> {
  const r = await npFetch(`/api/v1/orders/${encodeURIComponent(orderId)}`, {
    method: "DELETE",
  });
  // 200 belum tentu refund — cek status
  const d = r.json?.data || {};
  const st = String(d.status || "");
  if (!r.ok) return { success: false, error: errMsg(r.json, "Gagal batal") };
  if (st === "cancelled" || st === "expired") {
    return { success: true, data: d };
  }
  // Masih pending/awaiting — belum refund pasti
  return {
    success: false,
    error:
      st === "completed"
        ? "OTP sudah masuk, tidak bisa refund"
        : `Belum bisa dibatalkan (status: ${st || "unknown"}). Coba lagi nanti.`,
  };
}

export { isConfigured, PROVIDER };
