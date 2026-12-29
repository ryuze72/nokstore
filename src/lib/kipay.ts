/**
 * KiPay QRIS payment gateway (server-side only)
 * Docs: https://kipay.biz.id/docs
 * Key project: KIPAY_PROJECT_KEY (apg_...) — create transaksi
 * Key publik:  KIPAY_PUBLIC_KEY (qpg_pub_...) — tampilkan QR (aman di frontend)
 */

const BASE = (process.env.KIPAY_BASE_URL || "https://api.kipay.biz.id").replace(/\/$/, "");
const KEY = process.env.KIPAY_PROJECT_KEY || process.env.KIPAY_API_KEY || "";
/** Public checkout key — aman di URL QR frontend */
const PUBLIC_KEY =
  process.env.KIPAY_PUBLIC_KEY ||
  process.env.KIPAY_PUB_KEY ||
  "qpg_pub_LirlVkeTigj4C4bYs2tJZQIp3RXghPSh";
const MCP_TOKEN = process.env.KIPAY_MCP_TOKEN || "";
const MODE = (process.env.KIPAY_MODE || "production").toLowerCase();
const MCP_PROJECT_ID = Number(process.env.KIPAY_PROJECT_ID || "210") || 210;

export type KipayTx = {
  trx_id: string;
  requested_amount: number;
  unique_code: number;
  amount: number;
  fee_amount: number;
  status: "pending" | "paid" | "expired" | "failed" | "canceled";
  qr_payload?: string;
  qr_url?: string;
  payment_url?: string;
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

function pickPayload(d: Record<string, unknown>): string | undefined {
  const v =
    d.qr_payload ||
    d.qr_string ||
    d.qris_payload ||
    d.qr_content ||
    d.qr ||
    d.qris ||
    d.qrContent;
  return v ? String(v).trim() : undefined;
}

function pickUrl(d: Record<string, unknown>): string | undefined {
  const v = d.qr_url || d.qris_url || d.qr_image_url || d.image_url || d.qr_image;
  return v ? String(v).trim() : undefined;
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
    qr_payload: pickPayload(d),
    qr_url: pickUrl(d),
    payment_url: d.payment_url ? String(d.payment_url) : undefined,
    note: d.note ? String(d.note) : undefined,
    created_at: d.created_at ? String(d.created_at) : undefined,
    expires_at: d.expires_at ? String(d.expires_at) : undefined,
    mode: d.mode ? String(d.mode) : MODE,
  };
}

/** URL PNG QR aman di frontend (public key) */
export function publicQrUrl(trxId: string): string {
  const key = PUBLIC_KEY || KEY;
  return `${BASE}/api/pay/${encodeURIComponent(key)}/transactions/${encodeURIComponent(trxId)}/qr.png`;
}

export function publicPayPageUrl(trxId: string): string {
  const key = PUBLIC_KEY || KEY;
  return `${BASE}/pay/${encodeURIComponent(key)}?trx=${encodeURIComponent(trxId)}`;
}

/** POST /api/pay/{KEY}/transactions */
export async function createTransaction(
  amount: number,
  note: string
): Promise<KipayResult> {
  if (KEY) {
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
      const raw = (res.json.data || res.json.transaction || res.json) as Record<string, unknown>;
      if (!raw || (!raw.trx_id && !raw.id)) {
        lastErr = String(res.json.error || res.json.message || "Respons KiPay tanpa trx_id");
        continue;
      }
      const tx = mapTx(raw);
      if (tx.trx_id) {
        tx.qr_url = publicQrUrl(tx.trx_id);
        tx.payment_url = tx.payment_url || publicPayPageUrl(tx.trx_id);
      }
      if (!tx.qr_payload && tx.trx_id) {
        try {
          const st = await getTransaction(tx.trx_id);
          if (st.success && st.data?.qr_payload) tx.qr_payload = st.data.qr_payload;
        } catch {
          /* ignore */
        }
      }
      return { success: true, data: tx };
    }
    console.error("[kipay] direct create failed", lastErr);
  }

  if (MCP_TOKEN) {
    return createViaMcp(amount, note);
  }

  return {
    success: false,
    error: KEY
      ? "Gagal membuat transaksi KiPay (direct)"
      : "KIPAY_PROJECT_KEY / KIPAY_MCP_TOKEN belum di-set di Vercel",
  };
}

async function createViaMcp(amount: number, note: string): Promise<KipayResult> {
  try {
    const requestId = `ns_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const res = await fetch(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${MCP_TOKEN}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "create_transaction",
          arguments: {
            request_id: requestId,
            project_id: MCP_PROJECT_ID,
            mode: MODE === "sandbox" ? "sandbox" : "production",
            amount: Math.round(amount),
            note: note.slice(0, 160),
          },
        },
      }),
      cache: "no-store",
    });
    const json = (await res.json()) as {
      result?: { content?: { type: string; text: string }[]; isError?: boolean };
      error?: { message?: string };
    };
    if (json.error) {
      return { success: false, error: json.error.message || "MCP error" };
    }
    const text = json.result?.content?.[0]?.text || "";
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return { success: false, error: "MCP response bukan JSON" };
    }
    if (json.result?.isError) {
      return { success: false, error: String(data.error || data.message || text).slice(0, 200) };
    }
    const tx = mapTx(data);
    if (tx.trx_id) {
      tx.qr_url = publicQrUrl(tx.trx_id);
      tx.payment_url = tx.payment_url || publicPayPageUrl(tx.trx_id);
    }
    return { success: true, data: tx };
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "MCP create gagal",
    };
  }
}

export async function scrapeInvoiceQr(paymentUrl: string): Promise<string | undefined> {
  try {
    const res = await fetch(paymentUrl, {
      cache: "no-store",
      headers: { Accept: "text/html" },
    });
    if (!res.ok) return undefined;
    const html = await res.text();
    const m = html.match(/src="(data:image\/png;base64,[A-Za-z0-9+/=]+)"/);
    return m?.[1];
  } catch {
    return undefined;
  }
}

export async function getTransaction(trxId: string): Promise<KipayResult> {
  const keys = [PUBLIC_KEY, KEY].filter(Boolean);
  for (const k of keys) {
    try {
      const path = `/api/pay/${encodeURIComponent(k)}/transactions/${encodeURIComponent(trxId)}`;
      const res = await fetch(`${BASE}${path}`, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const text = await res.text();
      let json: Record<string, unknown> | undefined;
      try {
        json = text ? (JSON.parse(text) as Record<string, unknown>) : undefined;
      } catch {
        json = undefined;
      }
      if (!json) continue;
      const raw = (json.data || json.transaction || json) as Record<string, unknown>;
      if (raw && (raw.trx_id || raw.id || raw.qr_payload)) {
        const tx = mapTx(raw, trxId);
        if (tx.trx_id) {
          tx.qr_url = publicQrUrl(tx.trx_id);
          tx.payment_url = tx.payment_url || publicPayPageUrl(tx.trx_id);
        }
        return { success: true, data: tx };
      }
    } catch {
      /* next */
    }
  }
  return { success: false, error: "Transaksi tidak ditemukan" };
}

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
  ];
  for (const path of paths) {
    const res = await kipayFetch(path, { method: "GET", timeoutMs: 8000 });
    if (!res.ok || !res.json) continue;
    const root = res.json as Record<string, unknown>;
    const d = (root.data || root) as Record<string, unknown>;
    for (const c of [d.balance, d.available_balance, d.amount, root.balance]) {
      if (c != null && Number.isFinite(Number(c))) {
        return { success: true, balance: Number(c), rawPath: path };
      }
    }
  }
  return {
    success: false,
    balance: null,
    error: "API KiPay tidak mengembalikan saldo",
  };
}

/** GET QR PNG — coba public key dulu (sama seperti halaman bayar resmi) */
export async function getQrPng(
  trxId: string
): Promise<{ success: boolean; error?: string; bytes?: Uint8Array }> {
  const keys = [PUBLIC_KEY, KEY].filter(Boolean);
  if (keys.length === 0) return { success: false, error: "KIPAY key belum di-set" };
  let lastErr = "QR gagal";
  for (const k of keys) {
    const path = `/api/pay/${encodeURIComponent(k)}/transactions/${encodeURIComponent(trxId)}/qr.png`;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(`${BASE}${path}`, { signal: ctrl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (!res.ok) {
        lastErr = `QR HTTP ${res.status}`;
        continue;
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.length > 100) return { success: true, bytes: buf };
      lastErr = "QR kosong";
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "Gagal ambil QR";
    }
  }
  return { success: false, error: lastErr };
}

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
    return {
      success: false,
      error: String(res.json?.error || res.json?.message || `HTTP ${res.status}`),
    };
  }
  const raw = (res.json.data || res.json) as Record<string, unknown>;
  return { success: true, data: mapTx(raw, trxId) };
}

export function isConfigured() {
  return Boolean(KEY || MCP_TOKEN || PUBLIC_KEY);
}

export function publicConfig() {
  return {
    gateway: "kipay",
    mode: MODE,
    configured: isConfigured(),
    base: BASE,
    hasDirectKey: Boolean(KEY),
    hasPublicKey: Boolean(PUBLIC_KEY),
    hasMcp: Boolean(MCP_TOKEN),
  };
}
