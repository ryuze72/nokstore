/**
 * KiPay QRIS payment gateway (server-side only)
 * Docs: https://kipay.id/docs
 * Base: KIPAY_BASE_URL (default https://api.kipay.biz.id)
 * Key:  KIPAY_PROJECT_KEY (apg_... or path key)
 */

const BASE = (process.env.KIPAY_BASE_URL || "https://api.kipay.biz.id").replace(/\/$/, "");
const KEY = process.env.KIPAY_PROJECT_KEY || process.env.KIPAY_API_KEY || "";
const MODE = (process.env.KIPAY_MODE || "production").toLowerCase();

export type KipayTx = {
  trx_id: string;
  requested_amount: number;
  unique_code: number;
  amount: number;
  fee_amount: number;
  status: "pending" | "paid" | "expired" | "failed" | "canceled";
  qr_payload?: string;
  qr_url?: string;
  note?: string;
  created_at?: string;
  expires_at?: string;
  mode?: string;
};

export type KipayResult<T = KipayTx> = {
  success: boolean;
  error?: string;
  data?: T;
};

function keyPath(): string {
  return KEY;
}

async function kipayFetch(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; json?: Record<string, unknown>; text?: string }> {
  if (!KEY) {
    return { ok: false, status: 0, json: { error: "KIPAY_PROJECT_KEY belum di-set di Vercel" } };
  }
  const timeoutMs = init.timeoutMs ?? 20000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      signal: ctrl.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let json: Record<string, unknown> | undefined;
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : undefined;
    } catch {
      json = undefined;
    }
    return { ok: res.ok, status: res.status, json, text };
  } catch (e) {
    const msg =
      e instanceof Error
        ? e.name === "AbortError"
          ? "Timeout koneksi ke KiPay"
          : e.message
        : "Network error KiPay";
    console.error("[kipay]", path, msg);
    return { ok: false, status: 0, json: { error: msg } };
  } finally {
    clearTimeout(timer);
  }
}

function mapTx(d: Record<string, unknown>, fallbackId?: string): KipayTx {
  const raw = String(d.status || "pending").toLowerCase();
  let status: KipayTx["status"] = "pending";
  if (raw === "paid" || raw === "success" || raw === "settlement") status = "paid";
  else if (raw === "expired") status = "expired";
  else if (raw === "failed") status = "failed";
  else if (raw === "canceled" || raw === "cancelled") status = "canceled";

  return {
    trx_id: String(d.trx_id || d.id || fallbackId || ""),
    requested_amount: Number(d.requested_amount ?? d.amount ?? 0),
    unique_code: Number(d.unique_code ?? 0),
    amount: Number(d.amount ?? d.requested_amount ?? 0),
    fee_amount: Number(d.fee_amount ?? 0),
    status,
    qr_payload: d.qr_payload ? String(d.qr_payload) : undefined,
    qr_url: d.qr_url ? String(d.qr_url) : undefined,
    note: d.note ? String(d.note) : undefined,
    created_at: d.created_at ? String(d.created_at) : undefined,
    expires_at: d.expires_at ? String(d.expires_at) : undefined,
    mode: d.mode ? String(d.mode) : MODE,
  };
}

/** POST /api/pay/{KEY}/transactions */
export async function createTransaction(
  amount: number,
  note: string
): Promise<KipayResult> {
  const path = `/api/pay/${encodeURIComponent(keyPath())}/transactions`;
  let lastErr = "Gagal membuat transaksi KiPay";

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await kipayFetch(path, {
      method: "POST",
      body: JSON.stringify({ amount: Math.round(amount), note }),
      timeoutMs: 20000,
    });
    if (!res.json) {
      lastErr = res.text?.slice(0, 120) || `HTTP ${res.status} (bukan JSON)`;
      continue;
    }
    if (!res.ok && res.json.success === false) {
      lastErr = String(res.json.error || res.json.message || `HTTP ${res.status}`);
      if (res.status >= 400 && res.status < 500) break;
      continue;
    }
    const raw = (res.json.data || res.json) as Record<string, unknown>;
    if (!raw || (!raw.trx_id && !raw.id)) {
      lastErr = String(res.json.error || res.json.message || "Respons KiPay tanpa trx_id");
      continue;
    }
    return { success: true, data: mapTx(raw) };
  }
  return { success: false, error: lastErr };
}

/** GET /api/pay/{KEY}/transactions/{trx_id} */
export async function getTransaction(trxId: string): Promise<KipayResult> {
  const path = `/api/pay/${encodeURIComponent(keyPath())}/transactions/${encodeURIComponent(trxId)}`;
  const res = await kipayFetch(path, { method: "GET", timeoutMs: 15000 });
  if (!res.json) {
    return { success: false, error: res.text?.slice(0, 120) || `HTTP ${res.status}` };
  }
  if (!res.ok && res.json.success === false) {
    return { success: false, error: String(res.json.error || res.json.message || `HTTP ${res.status}`) };
  }
  const raw = (res.json.data || res.json) as Record<string, unknown>;
  if (!raw || (!raw.trx_id && !raw.id && !trxId)) {
    return { success: false, error: String(res.json.error || "Transaksi tidak ditemukan") };
  }
  return { success: true, data: mapTx(raw, trxId) };
}

/**
 * Saldo wallet/settlement KiPay (jika endpoint tersedia di project key).
 * Mencoba beberapa path umum; null jika API tidak expose saldo.
 */
export async function getBalance(): Promise<{
  success: boolean;
  balance: number | null;
  currency?: string;
  error?: string;
  rawPath?: string;
}> {
  if (!KEY) {
    return { success: false, balance: null, error: "KIPAY_PROJECT_KEY belum di-set" };
  }
  const paths = [
    `/api/pay/${encodeURIComponent(keyPath())}/balance`,
    `/api/pay/${encodeURIComponent(keyPath())}/wallet`,
    `/api/pay/${encodeURIComponent(keyPath())}/account`,
    `/api/pay/${encodeURIComponent(keyPath())}/me`,
  ];
  for (const path of paths) {
    const res = await kipayFetch(path, { method: "GET", timeoutMs: 8000 });
    if (!res.ok || !res.json) continue;
    const root = res.json as Record<string, unknown>;
    const d = (root.data || root) as Record<string, unknown>;
    const candidates = [
      d.balance,
      d.wallet_balance,
      d.available_balance,
      d.settlement_balance,
      d.saldo,
      root.balance,
    ];
    for (const c of candidates) {
      if (c == null || c === "") continue;
      const n = Number(c);
      if (Number.isFinite(n)) {
        return {
          success: true,
          balance: n,
          currency: String(d.currency || "IDR"),
          rawPath: path,
        };
      }
    }
  }
  return {
    success: false,
    balance: null,
    error: "API KiPay tidak mengembalikan saldo (cek dashboard kipay.id)",
  };
}

/** GET QR PNG bytes from KiPay */
export async function getQrPng(trxId: string): Promise<{ success: boolean; error?: string; bytes?: Uint8Array }> {
  const path = `/api/pay/${encodeURIComponent(keyPath())}/transactions/${encodeURIComponent(trxId)}/qr.png`;
  if (!KEY) return { success: false, error: "KIPAY_PROJECT_KEY belum di-set" };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    const res = await fetch(`${BASE}${path}`, { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) return { success: false, error: `QR HTTP ${res.status}` };
    const buf = new Uint8Array(await res.arrayBuffer());
    return { success: true, bytes: buf };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Gagal ambil QR" };
  }
}

/** Sandbox only */
export async function simulatePaid(trxId: string, provider = "shopeepay"): Promise<KipayResult> {
  if (MODE !== "sandbox") {
    return { success: false, error: "Simulate hanya di mode sandbox" };
  }
  const path = `/api/pay/${encodeURIComponent(keyPath())}/transactions/${encodeURIComponent(trxId)}/simulate`;
  const res = await kipayFetch(path, {
    method: "POST",
    body: JSON.stringify({ provider }),
  });
  if (!res.ok || !res.json) {
    return { success: false, error: String(res.json?.error || res.json?.message || `HTTP ${res.status}`) };
  }
  const raw = (res.json.data || res.json) as Record<string, unknown>;
  return { success: true, data: mapTx(raw, trxId) };
}

export function isConfigured() {
  return Boolean(KEY);
}

export function publicConfig() {
  return {
    gateway: "kipay",
    mode: MODE,
    configured: isConfigured(),
    base: BASE,
  };
}
