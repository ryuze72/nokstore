// Vercel Serverless Proxy untuk Nokos Pusat API
// Hindari CORS + jangan expose API key ke browser jika pakai env NOKOS_API_KEY

export default async function handler(req, res) {
  // CORS untuk frontend sendiri
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Api-Key, Idempotency-Key");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Health check
  const parts = [].concat(req.query.path || []);
  if (parts[0] === "health") {
    return res.status(200).json({ ok: true, proxy: true });
  }

  // API key: utamakan env server, fallback header dari client
  const apiKey =
    process.env.NOKOS_API_KEY ||
    req.headers["x-api-key"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "");

  if (!apiKey) {
    return res.status(401).json({
      error: {
        code: "missing_api_key",
        message: "API key tidak ada. Set NOKOS_API_KEY di Vercel env, atau kirim X-Api-Key.",
      },
    });
  }

  const targetPath = parts.join("/");
  const url = new URL(`https://nokospusat.com/api/v1/${targetPath}`);

  // forward query (kecuali path)
  Object.entries(req.query || {}).forEach(([k, v]) => {
    if (k === "path") return;
    if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, x));
    else if (v != null) url.searchParams.set(k, v);
  });

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
  };

  if (req.headers["idempotency-key"]) {
    headers["Idempotency-Key"] = req.headers["idempotency-key"];
  }

  let body;
  if (req.method !== "GET" && req.method !== "HEAD") {
    headers["Content-Type"] = "application/json";
    body = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
  }

  try {
    const upstream = await fetch(url.toString(), {
      method: req.method,
      headers,
      body,
    });

    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json");
    return res.send(text);
  } catch (err) {
    return res.status(502).json({
      error: { code: "proxy_error", message: err.message || "Proxy gagal" },
    });
  }
}
