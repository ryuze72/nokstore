/**
 * ByFast payment gateway (QRIS)
 */

const BASE = process.env.BYFAST_API_BASE || "https://byfastt.biz.id";
const TOKEN = process.env.BYFAST_API_TOKEN || "";

export type ByfastCreateResult = {
  success: boolean;
  error?: string;
  data?: {
    transaction_id: string;
    qris_url: string;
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

export type ByfastTx = {
  trx_id: string;
  amount: number;
  pay_amount?: number;
  status: string;
  paid_at?: string;
  created_at?: string;
};

function authHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${TOKEN}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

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
    if (loc) return new URL(loc, BASE).toString();
  } catch {
    /* ignore */
  }
  return `/api/qris-image?trx=${encodeURIComponent(trxId)}`;
}

export async function createQris(
  creditAmount: number,
  feeAmount: number
): Promise<ByfastCreateResult> {
  if (!TOKEN) {
    return { success: false, error: "BYFAST_API_TOKEN belum di-set" };
  }

  try {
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

    let qrImage = trx ? await resolveQrImageUrl(trx) : qrPath;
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
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "ByFast network error",
    };
  }
}

export async function checkStatus(trxId: string): Promise<ByfastStatusResult> {
  if (!TOKEN) {
    return { success: false, error: "BYFAST_API_TOKEN belum di-set" };
  }

  try {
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
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e.message : "ByFast network error",
    };
  }
}

/** Ambil daftar transaksi ByFast (untuk sync saldo) */
export async function listTransactions(): Promise<{
  success: boolean;
  error?: string;
  data?: ByfastTx[];
}> {
  if (!TOKEN) {
    return { success: false, error: "BYFAST_API_TOKEN belum di-set" };
  }

  const paths = ["/api/transactions", "/api/list", "/api/history"];
  let lastErr = "gagal ambil transaksi";

  for (const path of paths) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        headers: authHeaders(),
        cache: "no-store",
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status} pada ${path}`;
        continue;
      }
      let json: Record<string, unknown>;
      try {
        json = await res.json();
      } catch {
        lastErr = `Invalid JSON (${path})`;
        continue;
      }
      if (json.success === false) {
        lastErr = String(json.message || json.error || lastErr);
        continue;
      }
      const rows = (json.data || json.transactions || json.result || []) as Record<
        string,
        unknown
      >[];
      if (!Array.isArray(rows)) {
        lastErr = "format data transaksi tidak dikenal";
        continue;
      }
      const list: ByfastTx[] = rows.map((t) => ({
        trx_id: String(t.trx_id || t.id || ""),
        amount: Number(t.amount || t.total_payment || 0),
        pay_amount: Number(t.amount || t.total_payment || 0),
        status: String(t.status || "").toLowerCase(),
        paid_at: t.paid_at ? String(t.paid_at) : undefined,
        created_at: t.created_at ? String(t.created_at) : undefined,
      }));
      return { success: true, data: list };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : "network error";
    }
  }

  return { success: false, error: lastErr };
}
