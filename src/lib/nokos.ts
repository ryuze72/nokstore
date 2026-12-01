/**
 * Nokos.co.id API client (server-side only)
 * Docs: https://nokos.co.id/api-docs
 *
 * server=s3 → Provider Prioritas Noko via Nomerin (src/lib/nomerin.ts)
 */

import { applyMarkup } from "./markup";
import { loadSettings } from "./settings";
import * as nomerin from "./nomerin";

const BASE = process.env.NOKOS_API_BASE || "https://nokos.co.id/api/";
const API_KEY = process.env.NOKOS_API_KEY || "";

export type NokosResponse<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
};

export type ProviderServer = "s1" | "s2" | "s3";

// Cache in-memory per instance (Vercel) — kurangi beban login/catalog
let servicesCache: { at: number; data: { code: string; name: string }[] } | null =
  null;
let countriesCache: {
  at: number;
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

export async function getBalance(): Promise<
  NokosResponse<{ balance: number; raw?: unknown }>
> {
  const r = await request("getBalance");
  if (r.success === false) {
    return { success: false, error: String(r.error || "gagal getBalance") };
  }
  const balance = pickBalance(r);
  return { success: true, data: { balance, raw: r } };
}

export async function getServices(
  server?: ProviderServer
): Promise<NokosResponse<{ code: string; name: string }[]>> {
  if (server === "s3") {
    if (!nomerin.isConfigured()) {
      return {
        success: false,
        error: "NOMERIN_API_KEY belum di-set (Provider Prioritas Noko)",
      };
    }
    return nomerin.getServices();
  }

  if (servicesCache && Date.now() - servicesCache.at < CACHE_MS) {
    return { success: true, data: servicesCache.data };
  }

  const r = await request("getServices");
  if (!r.success) return { success: false, error: r.error as string };

  const raw = r.services;
  let list: { code: string; name: string }[] = [];
  if (Array.isArray(raw)) {
    list = raw as { code: string; name: string }[];
  } else if (raw && typeof raw === "object") {
    list = Object.values(
      raw as Record<string, { code?: string; name?: string }>
    ).map((s, i) => ({
      code: s.code || Object.keys(raw as object)[i] || "",
      name: s.name || s.code || "",
    }));
  }
  list = list
    .map((s) => ({
      code: String(s.code || ""),
      name: String(s.name || s.code || ""),
    }))
    .filter((s) => s.code);
  list.sort((a, b) => a.name.localeCompare(b.name));
  servicesCache = { at: Date.now(), data: list };
  return { success: true, data: list };
}

export async function getCountries(
  server?: ProviderServer,
  service?: string
): Promise<NokosResponse<{ id: number; name: string; prefix: string }[]>> {
  if (server === "s3") {
    if (!nomerin.isConfigured()) {
      return {
        success: false,
        error: "NOMERIN_API_KEY belum di-set (Provider Prioritas Noko)",
      };
    }
    return nomerin.getCountries(service);
  }

  if (countriesCache && Date.now() - countriesCache.at < CACHE_MS) {
    return { success: true, data: countriesCache.data };
  }

  const r = await request("getCountries");
  if (!r.success) return { success: false, error: r.error as string };

  const raw = r.countries;
  let list: { id: number; name: string; prefix: string }[] = [];
  if (Array.isArray(raw)) {
    list = (raw as { id?: number; name?: string; prefix?: string }[]).map(
      (c) => ({
        id: Number(c.id),
        name: c.name || "",
        prefix: c.prefix || "",
      })
    );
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
  countriesCache = { at: Date.now(), data: list };
  return { success: true, data: list };
}

export async function getPrices(
  service?: string,
  country?: number,
  server: ProviderServer = "s2"
): Promise<
  NokosResponse<{
    rows: PriceRow[];
    markup: number;
    store_markup_pct: number;
    usd_idr_rate: number;
  }>
> {
  if (server === "s3") {
    if (!nomerin.isConfigured()) {
      return {
        success: false,
        error: "NOMERIN_API_KEY belum di-set (Provider Prioritas Noko)",
      };
    }
    return nomerin.getPrices(service, country);
  }

  await ensureSettings();

  const r = await request("getPrices", {
    params: { service, country, server },
  });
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
        priceIdr: applyMarkup(costIdr, undefined, countryId, server),
      });
    }
  }

  return {
    success: true,
    data: {
      rows,
      markup: nokosMarkup,
      store_markup_pct: 0,
      usd_idr_rate: rate,
    },
  };
}

export async function getAvailability(
  country = 6,
  server: ProviderServer = "s2"
) {
  if (server === "s3") {
    return { success: true as const, data: {} };
  }
  const r = await request("getAvailability", {
    params: { country, server },
  });
  if (!r.success) return { success: false as const, error: r.error as string };
  return { success: true as const, data: r.availability ?? r.data ?? r };
}

export type GetNumberData = {
  activation_id: number;
  phone: string;
  price: number;
  cost_price: number;
  sell_price: number;
  profit: number;
  expires_at: string;
  supplier?: string;
  status?: string;
};

export async function getNumber(opts: {
  service: string;
  country?: number;
  operator?: string;
  server?: ProviderServer;
  idempotencyKey?: string;
  estimatePrice?: number;
}): Promise<NokosResponse<GetNumberData>> {
  if (opts.server === "s3") {
    if (!nomerin.isConfigured()) {
      return {
        success: false,
        error: "NOMERIN_API_KEY belum di-set (Provider Prioritas Noko)",
      };
    }
    const nr = await nomerin.getNumber({
      service: opts.service,
      country: opts.country,
      estimatePrice: opts.estimatePrice,
      idempotencyKey: opts.idempotencyKey,
    });
    if (!nr.success) {
      return { success: false, error: String(nr.error || "Gagal order Nomerin") };
    }
    const d = nr.data as GetNumberData | undefined;
    if (!d) return { success: false, error: "Respon Nomerin kosong" };
    return { success: true, data: d };
  }

  await ensureSettings();

  const countryId = opts.country ?? 6;
  const r = await request("getNumber", {
    method: "POST",
    body: {
      service: opts.service,
      country: countryId,
      operator: opts.operator || "any",
      server: opts.server || "s2",
    },
    idempotencyKey: opts.idempotencyKey,
  });

  console.log("[nokos.getNumber] raw:", JSON.stringify(r));

  if (!r.success) return { success: false, error: String(r.error || "Gagal order") };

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

  if (!phone) {
    console.warn("[nokos.getNumber] phone kosong. raw keys:", Object.keys(r));
  }

  const sell = applyMarkup(costPrice, undefined, countryId, opts.server || "s2");

  const data: GetNumberData = {
    activation_id: activationId,
    phone,
    price: costPrice,
    cost_price: costPrice,
    sell_price: sell,
    profit: sell - costPrice,
    expires_at: String(
      r.expires_at ?? r.expires ?? (r.data as any)?.expires_at ?? ""
    ),
  };

  return { success: true, data };
}

export type GetStatusData = {
  status: string;
  code?: string;
  otp?: string;
  sms?: string;
  phone?: string;
};

export async function getStatus(
  id: number | string
): Promise<NokosResponse<GetStatusData>> {
  // Coba Nomerin dulu jika key ada (order Prioritas Noko), fallback Nokos
  if (nomerin.isConfigured()) {
    const nr = await nomerin.getStatus(id);
    if (nr.success && nr.data) {
      if (nr.data.status || nr.data.code || nr.data.phone) {
        return {
          success: true,
          data: {
            status: String(nr.data.status || "STATUS_WAIT_CODE"),
            code: nr.data.code,
            otp: nr.data.otp || nr.data.code,
            sms: nr.data.sms,
            phone: nr.data.phone,
          },
        };
      }
    }
  }

  const r = await request("getStatus", {
    params: { id },
  });

  console.log("[nokos.getStatus]", id, JSON.stringify(r));

  if (!r.success) {
    if (nomerin.isConfigured()) {
      const nr = await nomerin.getStatus(id);
      if (nr.success && nr.data) {
        return {
          success: true,
          data: {
            status: String(nr.data.status || "STATUS_WAIT_CODE"),
            code: nr.data.code,
            otp: nr.data.otp || nr.data.code,
            sms: nr.data.sms,
            phone: nr.data.phone,
          },
        };
      }
    }
    return { success: false, error: String(r.error || "Gagal cek status") };
  }

  const status = String(
    r.status ?? (r.data as any)?.status ?? "STATUS_WAIT_CODE"
  );

  const code = pickOtpCode(r);
  const sms = pickString(r, ["sms", "text", "message", "full_sms", "fullSms"]);

  return {
    success: true,
    data: {
      status,
      code: code || undefined,
      otp: code || undefined,
      sms: sms || undefined,
      phone: pickPhone(r) || undefined,
    },
  };
}

export async function setStatus(id: number | string, status: number) {
  const r = await request("setStatus", {
    method: "POST",
    body: { id, status },
  });
  if (!r.success) return { success: false, error: r.error as string };
  return { success: true, data: r };
}

export async function cancelActivation(
  id: number | string
): Promise<NokosResponse<unknown>> {
  if (nomerin.isConfigured()) {
    const nr = await nomerin.cancelActivation(id);
    if (nr.success) return { success: true, data: nr.data };
    // jika error "not found", lanjut coba Nokos
    if (!/not_found|ORDER_NOT_FOUND|tidak ditemukan/i.test(String(nr.error || ""))) {
      // masih bisa fallback
    }
  }

  const r = await request("cancelActivation", {
    method: "POST",
    body: { id },
  });
  if (!r.success) {
    if (nomerin.isConfigured()) {
      const nr = await nomerin.cancelActivation(id);
      if (nr.success) return { success: true, data: nr.data };
      return {
        success: false,
        error: String(nr.error || r.error || "Gagal batalkan"),
      };
    }
    return { success: false, error: String(r.error || "Gagal batalkan") };
  }
  return { success: true, data: r };
}

export async function getHistory(limit = 20, offset = 0, status?: string) {
  const r = await request("getHistory", {
    params: { limit, offset, status },
  });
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
  const r = await request("checkDeposit", {
    params: { transaction_id },
  });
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
