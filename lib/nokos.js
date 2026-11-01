const BASE = "https://nokospusat.com/api/v1";

function apiKey() {
  return process.env.NOKOS_API_KEY || "";
}

export async function nokosFetch(path, { method = "GET", body, idempotencyKey } = {}) {
  const key = apiKey();
  if (!key) {
    const err = new Error("NOKOS_API_KEY belum di-set di environment");
    err.status = 500;
    throw err;
  }
  const headers = {
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(json?.error?.message || json?.message || `Upstream ${res.status}`);
    err.status = res.status;
    err.data = json;
    throw err;
  }
  return json;
}

export function sellPrice(providerPrice, markupPct = 25) {
  const base = Number(providerPrice) || 0;
  return Math.ceil(base * (1 + markupPct / 100));
}
