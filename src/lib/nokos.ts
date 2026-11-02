/**
 * Nokos.co.id API client (server-side only)
 * Docs: https://nokos.co.id/api-docs
 */

const BASE = process.env.NOKOS_API_BASE || "https://nokos.co.id/api/";
const API_KEY = process.env.NOKOS_API_KEY || "";

export type NokosResponse<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
  prices?: Record<string, Record<string, { cost: number; count: number }>>;
  markup?: number;
  usd_idr_rate?: number;
  availability?: Record<string, number>;
};

async function request<T = unknown>(
  action: string,
  opts: {
    method?: "GET" | "POST";
    params?: Record<string, string | number | undefined>;
    body?: Record<string, string | number>;
    idempotencyKey?: string;
  } = {}
): Promise<NokosResponse<T>> {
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

  const res = await fetch(url.toString(), init);
  let json: NokosResponse<T>;
  try {
    json = await res.json();
  } catch {
    return { success: false, error: `Invalid JSON response (${res.status})` };
  }

  if (!res.ok && json.success !== false) {
    return { success: false, error: json.error || `HTTP ${res.status}` };
  }
  return json;
}

// --- Endpoints ---

export async function getBalance() {
  return request<{ balance: number }>("getBalance");
}

export async function getServices() {
  return request<{ code: string; name: string }[]>("getServices");
}

export async function getCountries() {
  return request<{ id: number; name: string; prefix: string }[]>("getCountries");
}

export async function getPrices(service?: string, country?: number, server: "s1" | "s2" = "s2") {
  return request("getPrices", {
    params: { service, country, server },
  });
}

export async function getAvailability(country = 6, server: "s1" | "s2" = "s2") {
  return request("getAvailability", {
    params: { country, server },
  });
}

export async function getNumber(opts: {
  service: string;
  country?: number;
  operator?: string;
  server?: "s1" | "s2";
  idempotencyKey?: string;
}) {
  return request<{
    activation_id: number;
    phone: string;
    price: number;
    expires_at: string;
  }>("getNumber", {
    method: "POST",
    body: {
      service: opts.service,
      country: opts.country ?? 6,
      operator: opts.operator || "any",
      server: opts.server || "s2",
    },
    idempotencyKey: opts.idempotencyKey,
  });
}

export async function getStatus(id: number | string) {
  return request<{
    status: string;
    code?: string;
    sms?: string;
  }>("getStatus", {
    params: { id },
  });
}

export async function setStatus(id: number | string, status: number) {
  return request("setStatus", {
    method: "POST",
    body: { id, status },
  });
}

export async function cancelActivation(id: number | string) {
  return request("cancelActivation", {
    method: "POST",
    body: { id },
  });
}

export async function getHistory(limit = 20, offset = 0, status?: string) {
  return request("getHistory", {
    params: { limit, offset, status },
  });
}

export async function createDeposit(amount: number, idempotencyKey?: string) {
  return request<{
    transaction_id: string;
    qris_url: string;
    amount: number;
    pay_amount: number;
    expires_at: string;
    bonus_percent?: number;
    bonus_amount?: number;
  }>("createDeposit", {
    method: "POST",
    body: { amount },
    idempotencyKey,
  });
}

export async function checkDeposit(transaction_id: string) {
  return request<{
    transaction_id: string;
    amount: number;
    pay_amount: number;
    status: "pending" | "paid" | "expired" | "failed";
    expires_at: string;
    paid_at?: string;
    created_at: string;
  }>("checkDeposit", {
    params: { transaction_id },
  });
}
