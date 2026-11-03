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

/**
 * Buat invoice QRIS.
 * @param creditAmount nominal pokok (saldo / yang ditampilkan)
 * @param feeAmount biaya tambahan (profit) → additional_amount
 * Total bayar = creditAmount + feeAmount
 */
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
  const qr =
    String(d.qr_image_url || "") ||
    (trx ? `${BASE}/qris/${trx}` : "") ||
    String(d.payment_url || "");

  return {
    success: true,
    data: {
      transaction_id: trx,
      qris_url: qr,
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
