/**
 * Nokos API client
 * Provider 1 (s1) = nokos.co.id
 * Provider 2 (s2) = nokospusat.com (provider_1 API)
 */

import { applyMarkup } from "./markup";
import { loadSettings } from "./settings";
import * as pusat from "./nokospusat";

const BASE = process.env.NOKOS_API_BASE || "https://nokos.co.id/api/";
const API_KEY = process.env.NOKOS_API_KEY || "";

/** s1 = coid, s2 = pusat */
function preferPusat(server?: string | null) {
  if (process.env.NOKOS_SUPPLIER === "coid") return false;
  if (process.env.NOKOS_SUPPLIER === "pusat") return pusat.isConfigured();
  const s = String(server || "s1").toLowerCase();
  if (s === "s2" || s === "pusat" || s === "p2" || s === "provider_2") {
    return pusat.isConfigured();
  }
  return false;
}

export type NokosResponse<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
};

let servicesCache: { at: number; key: string; data: { code: string; name: string }[] } | null =
  null;
let countriesCache: {
  at: number;
  key: string;
  data: { id: number; name: string; prefix: string }[];
} | null = null;
const CACHE_MS = 5 * 60 * 1000;

async function ensureSettings() {
  try {
    await loadSettings();
  } catch (e) {
    console.error("[nokos.ensureSettings]", e);
  }
}

async function request(
  action: string,
  opts: {
    method?: "GET" | "POST";
    params?: Record<string, string | number | undefined>;
    body?: Record<string, string | number>;
    idempotencyKey?: string;
  } = {}
): Promise<Record<string, unknown>> {
  if (!API_KEY) {
    return { success: false, error: "NOKOS_API_KEY belum di-set di environment" };
  }

  const url = new URL(BASE);
  url.searchParams.set("action", action);
  if (opts.params) {
    for (const [k, v] of Object.entries(opts.params)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-API-Key": API_KEY,
  };
  if (opts.idempotencyKey) {
    headers["X-Idempotency-Key"] = opts.idempotencyKey;
    headers["Idempotency-Key"] = opts.idempotencyKey;
  }

  const init: RequestInit = {
    method: opts.method || "GET",
    headers,
    cache: "no-store",
  };

  if (opts.method === "POST" && opts.body) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    init.body = new URLSearchParams(
      Object.entries(opts.body).map(([k, v]) => [k, String(v)])
    ).toString();
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url.toString(), { ...init, signal: ctrl.signal });
    let json: Record<string, unknown>;
    try {
      json = await res.json();
    } catch {
      return { success: false, error: `Invalid JSON response (${res.status})` };
    }

    if (!res.ok && json.success !== false) {
      return {
        success: false,
        error: (json.error as string) || `HTTP ${res.status}`,
      };
    }
    return json;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "fetch failed";
    if (/abort/i.test(msg)) {
      return { success: false, error: "Timeout koneksi ke Nokos" };
    }
    return { success: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

export type PriceRow = {
  countryId: number;
  service: string;
  costUsd: number;
  count: number;
  costIdr: number;
  priceIdr: number;
};

function toIdr(costUsd: number, rate: number) {
  return Math.ceil(costUsd * rate);
}

function pickBalance(r: Record<string, unknown>): number {
  const candidates = [
    r.balance,
    r.saldo,
    r.amount,
    (r.data as Record<string, unknown> | undefined)?.balance,
    (r.data as Record<string, unknown> | undefined)?.saldo,
    (r.user as Record<string, unknown> | undefined)?.balance,
  ];
  for (const c of candidates) {
    if (c == null || c === "") continue;
    const n = Number(c);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function pickString(r: Record<string, unknown>, keys: string[]): string {
  const sources: Record<string, unknown>[] = [r];
  if (r.data && typeof r.data === "object") {
    sources.push(r.data as Record<string, unknown>);
  }
  if (r.result && typeof r.result === "object") {
    sources.push(r.result as Record<string, unknown>);
  }
  for (const src of sources) {
    for (const k of keys) {
      const v = src[k];
      if (v == null || v === "") continue;
      const s = String(v).trim();
      if (s) return s;
    }
  }
  return "";
}

function pickPhone(r: Record<string, unknown>): string {
  const raw = pickString(r, [
    "phone",
    "number",
    "phone_number",
    "phoneNumber",
    "msisdn",
    "msisdn_number",
    "activationPhone",
    "activation_phone",
    "phoneNumberFull",
    "full_phone",
  ]);
  return raw.replace(/^\+/, "").replace(/\s+/g, "");
}

function pickOtpCode(r: Record<string, unknown>): string | undefined {
  const code = pickString(r, [
    "code",
    "otp",
    "otp_code",
    "otpCode",
    "sms_code",
    "smsCode",
    "verification_code",
    "verificationCode",
    "pin",
    "message_code",
  ]);
  if (code) return code;
  const sms = pickString(r, ["sms", "text", "message", "full_sms", "fullSms"]);
  if (sms) {
    const m = sms.match(/\b(\d{4,8})\b/);
    if (m) return m[1];
  }
  return undefined;
}

export async function getBalance(server?: string): Promise<
  NokosResponse<{ balance: number; raw?: unknown; supplier?: string }>
> {
  if (preferPusat(server)) {
    const r = await pusat.getBalance();
    if (r.success)
      return {
        success: true,
        data: { balance: r.data?.balance ?? 0, raw: r.data, supplier: "pusat" },
      };
    return { success: false, error: r.error };
  }
  const r = await request("getBalance");
  if (r.success === false) {
    return { success: false, error: String(r.error || "gagal getBalance") };
  }
  return { success: true, data: { balance: pickBalance(r), raw: r, supplier: "coid" } };
}

export async function getServices(
  server?: string
): Promise<NokosResponse<{ code: string; name: string }[]>> {
  const key = preferPusat(server) ? "pusat" : "coid";
  if (servicesCache && servicesCache.key === key && Date.now() - servicesCache.at < CACHE_MS) {
    return { success: true, data: servicesCache.data };
  }

  if (preferPusat(server)) {
    const r = await pusat.getServices();
    if (!r.success) return { success: false, error: r.error };
    const list = (r.data || []).map((s) => ({
      code: s.id || s.code,
      name: s.name,
    }));
    servicesCache = { at: Date.now(), key, data: list };
    return { success: true, data: list };
  }

  const r = await request("getServices");
  if (!r.success) return { success: false, error: r.error as string };
  const raw = r.services;
  let list: { code: string; name: string }[] = [];
  if (Array.isArray(raw)) {
    list = raw as { code: string; name: string }[];
  } else if (raw && typeof raw === "object") {
    list = Object.values(raw as Record<string, { code?: string; name?: string }>).map(
      (s, i) => ({
        code: s.code || Object.keys(raw as object)[i] || "",
        name: s.name || s.code || "",
      })
    );
  }
  list = list
    .map((s) => ({ code: String(s.code || ""), name: String(s.name || s.code || "") }))
    .filter((s) => s.code);
  list.sort((a, b) => a.name.localeCompare(b.name));
  servicesCache = { at: Date.now(), key, data: list };
  return { success: true, data: list };
}

export async function getCountries(
  server?: string
): Promise<NokosResponse<{ id: number; name: string; prefix: string }[]>> {
  const key = preferPusat(server) ? "pusat" : "coid";
  if (countriesCache && countriesCache.key === key && Date.now() - countriesCache.at < CACHE_MS) {
    return { success: true, data: countriesCache.data };
  }

  if (preferPusat(server)) {
    const svcs = await pusat.getServices();
    const wa =
      (svcs.data || []).find((s) => /whatsapp/i.test(s.name)) || (svcs.data || [])[0];
    if (!wa) {
      return { success: true, data: [{ id: 6, name: "Indonesia", prefix: "62" }] };
    }
    const r = await pusat.getCountries(wa.id);
    if (!r.success) return { success: false, error: r.error };
    const data = (r.data || []).map((c) => ({
      id: c.id || Number(c.country_code) || 6,
      name: c.name,
      prefix: c.prefix || "",
    }));
    countriesCache = { at: Date.now(), key, data };
    return { success: true, data };
  }

  const r = await request("getCountries");
  if (!r.success) return { success: false, error: r.error as string };
  const raw = r.countries;
  let list: { id: number; name: string; prefix: string }[] = [];
  if (Array.isArray(raw)) {
    list = (raw as { id?: number; name?: string; prefix?: string }[]).map((c) => ({
      id: Number(c.id),
      name: c.name || "",
      prefix: c.prefix || "",
    }));
  } else if (raw && typeof raw === "object") {
    list = Object.entries(raw as Record<string, string>).map(([id, name]) => ({
      id: Number(id),
      name: String(name),
      prefix: "",
    }));
  }
  list.sort((a, b) => a.name.localeCompare(b.name));
  const idx = list.findIndex((c) => c.id === 6 || /indonesia/i.test(c.name));
  if (idx > 0) {
    const [item] = list.splice(idx, 1);
    list.unshift(item);
  }
  countriesCache = { at: Date.now(), key, data: list };
  return { success: true, data: list };
}

export async function getPrices(
  service?: string,
  country?: number,
  server: "s1" | "s2" = "s1"
): Promise<
  NokosResponse<{
    rows: PriceRow[];
    markup: number;
    store_markup_pct: number;
    usd_idr_rate: number;
  }>
> {
  if (preferPusat(server) && service) {
    const cheap = await pusat.getCheapestPrice(String(service), country ?? 6);
    if (!cheap.success || !cheap.data) {
      return { success: false, error: cheap.error || "Tidak ada harga Pusat" };
    }
    return {
      success: true,
      data: {
        rows: [
          {
            countryId: country ?? 6,
            service: String(service),
            costUsd: 0,
            count: cheap.data.count,
            costIdr: cheap.data.costIdr,
            priceIdr: cheap.data.priceIdr,
          },
        ],
        markup: 0,
        store_markup_pct: 0,
        usd_idr_rate: 0,
      },
    };
  }
  await ensureSettings();
  const r = await request("getPrices", { params: { service, country, server } });
  if (!r.success) return { success: false, error: r.error as string };
  const nokosMarkup = Number(r.markup ?? 0);
  const rate = Number(r.usd_idr_rate ?? 16000);
  const prices = (r.prices || {}) as Record<
    string,
    Record<string, { cost?: number; count?: number }>
  >;
  const rows: PriceRow[] = [];
  for (const [cid, services] of Object.entries(prices)) {
    for (const [svc, info] of Object.entries(services || {})) {
      if (service && svc !== service) continue;
      const cost = Number(info?.cost ?? 0);
      const count = Number(info?.count ?? 0);
      const costIdr = toIdr(cost, rate);
      const countryId = Number(cid);
      rows.push({
        countryId,
        service: svc,
        costUsd: cost,
        count,
        costIdr,
        priceIdr: applyMarkup(costIdr, undefined, countryId),
      });
    }
  }
  return {
    success: true,
    data: { rows, markup: nokosMarkup, store_markup_pct: 0, usd_idr_rate: rate },
  };
}

export async function getAvailability(country = 6, server: "s1" | "s2" = "s1") {
  if (preferPusat(server)) {
    return { success: true, data: { note: "pusat-offers", country, server } };
  }
  const r = await request("getAvailability", { params: { country, server } });
  if (!r.success) return { success: false, error: r.error as string };
  return { success: true, data: r.availability ?? r.data ?? r };
}

export async function getNumber(opts: {
  service: string;
  country?: number;
  operator?: string;
  server?: "s1" | "s2";
  idempotencyKey?: string;
}) {
  const server = opts.server || "s1";
  if (preferPusat(server)) {
    const order = await pusat.createOrder({
      serviceId: opts.service,
      countryCode: opts.country ?? 6,
      idempotencyKey: opts.idempotencyKey,
    });
    if (!order.success || !order.data) {
      return { success: false, error: order.error || "Gagal order Pusat" };
    }
    return {
      success: true,
      data: {
        activation_id: order.data.activation_id,
        phone: order.data.phone,
        price: order.data.cost_price,
        cost_price: order.data.cost_price,
        sell_price: order.data.sell_price,
        profit: order.data.sell_price - order.data.cost_price,
        expires_at: "",
        supplier: "pusat",
      },
    };
  }

  await ensureSettings();
  const countryId = opts.country ?? 6;
  const r = await request("getNumber", {
    method: "POST",
    body: {
      service: opts.service,
      country: countryId,
      operator: opts.operator || "any",
      server: server === "s1" ? "s1" : "s2",
    },
    idempotencyKey: opts.idempotencyKey,
  });
  console.log("[nokos.getNumber] raw:", JSON.stringify(r));
  if (!r.success) return { success: false, error: r.error as string };
  const costPrice = Number(
    r.price ?? r.cost ?? (r.data as any)?.price ?? (r.data as any)?.cost ?? 0
  );
  const activationId = Number(
    r.activation_id ??
      r.id ??
      r.activationId ??
      (r.data as any)?.activation_id ??
      (r.data as any)?.id ??
      0
  );
  const phone = pickPhone(r);
  const sell = applyMarkup(costPrice, undefined, countryId);
  return {
    success: true,
    data: {
      activation_id: activationId,
      phone,
      price: costPrice,
      cost_price: costPrice,
      sell_price: sell,
      profit: sell - costPrice,
      expires_at: String(r.expires_at ?? r.expires ?? (r.data as any)?.expires_at ?? ""),
      supplier: "coid",
    },
  };
}

export async function getStatus(id: number | string) {
  // ID non-numerik → Pusat
  if (!/^\d+$/.test(String(id)) && pusat.isConfigured()) {
    const r = await pusat.getOrder(String(id));
    if (r.success && r.data) {
      return {
        success: true,
        data: {
          status: r.data.status,
          code: r.data.otp,
          sms: undefined as string | undefined,
          phone: r.data.phone,
        },
      };
    }
    return { success: false, error: r.error || "Gagal status Pusat" };
  }
  const r = await request("getStatus", { params: { id } });
  console.log("[nokos.getStatus]", id, JSON.stringify(r));
  if (!r.success) return { success: false, error: r.error as string };
  const status = String(r.status ?? (r.data as any)?.status ?? "STATUS_WAIT_CODE");
  const code = pickOtpCode(r);
  const sms = pickString(r, ["sms", "text", "message", "full_sms", "fullSms"]);
  return {
    success: true,
    data: {
      status,
      code: code || undefined,
      sms: sms || undefined,
      phone: pickPhone(r) || undefined,
    },
  };
}

export async function setStatus(id: number | string, status: number) {
  if (!/^\d+$/.test(String(id))) {
    return { success: true, data: { note: "pusat-no-setStatus" } };
  }
  const r = await request("setStatus", { method: "POST", body: { id, status } });
  if (!r.success) return { success: false, error: r.error as string };
  return { success: true, data: r };
}

export async function cancelActivation(id: number | string) {
  if (!/^\d+$/.test(String(id)) && pusat.isConfigured()) {
    return pusat.cancelOrder(String(id));
  }
  const r = await request("cancelActivation", { method: "POST", body: { id } });
  if (!r.success) return { success: false, error: r.error as string };
  return { success: true, data: r };
}

export async function getHistory(limit = 20, offset = 0, status?: string) {
  const r = await request("getHistory", { params: { limit, offset, status } });
  if (!r.success) return { success: false, error: r.error as string };
  return { success: true, data: r.history ?? r.data ?? r };
}

export async function createDeposit(amount: number, idempotencyKey?: string) {
  const r = await request("createDeposit", {
    method: "POST",
    body: { amount },
    idempotencyKey,
  });
  if (!r.success) return { success: false, error: r.error as string };
  return {
    success: true,
    data: {
      transaction_id: String(r.transaction_id ?? r.id ?? ""),
      qris_url: String(r.qris_url ?? r.qr_url ?? r.qr ?? ""),
      amount: Number(r.amount ?? amount),
      pay_amount: Number(r.pay_amount ?? r.amount ?? amount),
      expires_at: String(r.expires_at ?? ""),
      bonus_percent: r.bonus_percent ? Number(r.bonus_percent) : undefined,
      bonus_amount: r.bonus_amount ? Number(r.bonus_amount) : undefined,
    },
  };
}

export async function checkDeposit(transaction_id: string) {
  const r = await request("checkDeposit", { params: { transaction_id } });
  if (!r.success) return { success: false, error: r.error as string };
  return {
    success: true,
    data: {
      transaction_id: String(r.transaction_id ?? transaction_id),
      amount: Number(r.amount ?? 0),
      pay_amount: Number(r.pay_amount ?? r.amount ?? 0),
      status: String(r.status ?? "pending") as
        | "pending"
        | "paid"
        | "expired"
        | "failed",
      expires_at: String(r.expires_at ?? ""),
      paid_at: r.paid_at ? String(r.paid_at) : undefined,
      created_at: String(r.created_at ?? ""),
    },
  };
}
