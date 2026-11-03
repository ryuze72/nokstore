/**
 * ByFast payment gateway (QRIS)
 * POST /api/create  { type, amount, additional_amount }
 * POST /api/status  { trx_id }
 */

const BASE = process.env.BYFAST_API_BASE || "https://byfastt.biz.id";
const TOKEN = process.env.BYFAST_API_TOKEN || "";

export type ByfastCreateResult = {
  success: boolean;
  error?: string;
  data?: {
    transaction_id: string;
    qris_url: string;
    /** URL gambar QR langsung (proxy / qrserver) — tampil di modal, tanpa buka web ByFast */
    qr_image: string;
    payment_url?: string;
    amount: number;
    pay_amount: number;
    fee_amount: number;
    credit_amount: number;
    status: string;
    expires_at: string;
  };
};

export type ByfastStatusResult = {
  success: boolean;
  error?: string;
  data?: {
    transaction_id: string;
    amount: number;
    pay_amount: number;
    status: "pending" | "paid" | "expired" | "failed" | "canceled";
    expires_at?: string;
    paid_at?: string;
    payment_method?: string;
  };
};

function authHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${TOKEN}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

/** Resolve redirect ByFast /qris/ID → URL gambar akhir (biasanya api.qrserver.com) */
export async function resolveQrImageUrl(trxId: string): Promise<string> {
  const pageUrl = `${BASE}/qris/${trxId}`;
  try {
    const res = await fetch(pageUrl, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
    });
    const loc = res.headers.get("location");
    if (loc && /^https?:\/\//i.test(loc)) return loc;
    // follow once if 302 relative
    if (loc) {
      const abs = new URL(loc, BASE).toString();
      return abs;
    }
  } catch {
    /* ignore */
  }
  // fallback: proxy path di app kita
  return `/api/qris-image?trx=${encodeURIComponent(trxId)}`;
}

export async function createQris(
  creditAmount: number,
  feeAmount: number
): Promise<ByfastCreateResult> {
  if (!TOKEN) {
    return { success: false, error: "BYFAST_API_TOKEN belum di-set" };
  }

  const res = await fetch(`${BASE}/api/create`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      type: "qris",
      amount: Math.round(creditAmount),
      additional_amount: Math.round(Math.max(0, feeAmount)),
    }),
    cache: "no-store",
  });

  let json: Record<string, unknown>;
  try {
    json = await res.json();
  } catch {
    return { success: false, error: `Invalid JSON (${res.status})` };
  }

  if (!json.success) {
    return {
      success: false,
      error: String(json.message || json.error || `HTTP ${res.status}`),
    };
  }

  const d = (json.data || {}) as Record<string, unknown>;
  const pay = Number(d.amount ?? creditAmount + feeAmount);
  const trx = String(d.trx_id ?? "");
  const qrPath =
    String(d.qr_image_url || "") ||
    (trx ? `${BASE}/qris/${trx}` : "") ||
    String(d.payment_url || "");

  // Ambil URL gambar final agar <img> langsung tampil di modal
  let qrImage = trx ? await resolveQrImageUrl(trx) : qrPath;
  // selalu sediakan proxy lokal sebagai cadangan
  if (trx && !qrImage.includes("qrserver") && !qrImage.startsWith("/api/")) {
    qrImage = `/api/qris-image?trx=${encodeURIComponent(trx)}`;
  }

  return {
    success: true,
    data: {
      transaction_id: trx,
      qris_url: qrPath,
      qr_image: qrImage,
      payment_url: d.payment_url ? String(d.payment_url) : undefined,
      amount: pay,
      pay_amount: pay,
      fee_amount: Math.round(feeAmount),
      credit_amount: Math.round(creditAmount),
      status: String(d.status ?? "pending"),
      expires_at: String(d.expires_at ?? ""),
    },
  };
}

export async function checkStatus(trxId: string): Promise<ByfastStatusResult> {
  if (!TOKEN) {
    return { success: false, error: "BYFAST_API_TOKEN belum di-set" };
  }

  const res = await fetch(`${BASE}/api/status`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ trx_id: trxId }),
    cache: "no-store",
  });

  let json: Record<string, unknown>;
  try {
    json = await res.json();
  } catch {
    return { success: false, error: `Invalid JSON (${res.status})` };
  }

  if (!json.success && !json.status) {
    return {
      success: false,
      error: String(json.message || json.error || `HTTP ${res.status}`),
    };
  }

  const d = (json.data || {}) as Record<string, unknown>;
  const raw = String(d.status ?? json.status ?? "pending").toLowerCase();
  let status: "pending" | "paid" | "expired" | "failed" | "canceled" = "pending";
  if (raw === "paid" || raw === "success" || raw === "settlement") status = "paid";
  else if (raw === "expired") status = "expired";
  else if (raw === "canceled" || raw === "cancelled") status = "canceled";
  else if (raw === "failed") status = "failed";

  return {
    success: true,
    data: {
      transaction_id: String(d.trx_id ?? trxId),
      amount: Number(d.amount ?? 0),
      pay_amount: Number(d.amount ?? 0),
      status,
      expires_at: d.expires_at ? String(d.expires_at) : undefined,
      paid_at: d.paid_at ? String(d.paid_at) : undefined,
      payment_method: d.payment_method ? String(d.payment_method) : undefined,
    },
  };
}
