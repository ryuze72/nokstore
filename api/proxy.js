// Single proxy entry: /api/proxy?path=/services&limit=100
// Avoids flaky catch-all routing on some Vercel setups

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Api-Key, Idempotency-Key"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Health
  if (req.query.health === "1" || req.query.path === "/health") {
    return res.status(200).json({ ok: true, proxy: true });
  }

  const apiKey =
    process.env.NOKOS_API_KEY ||
    req.headers["x-api-key"] ||
    (req.headers.authorization || "").replace(/^Bearer\s+/i, "");

  if (!apiKey) {
    return res.status(401).json({
      error: {
        code: "missing_api_key",
        message:
          "API key tidak ada. Set NOKOS_API_KEY di Vercel Environment Variables.",
      },
    });
  }

  let targetPath = req.query.path || "/";
  if (Array.isArray(targetPath)) targetPath = targetPath[0];
  if (!targetPath.startsWith("/")) targetPath = "/" + targetPath;

  const url = new URL("https://nokospusat.com/api/v1" + targetPath);

  // Forward other query params except path/health
  Object.entries(req.query || {}).forEach(([k, v]) => {
    if (k === "path" || k === "health") return;
    if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, x));
    else if (v != null) url.searchParams.set(k, String(v));
  });

  const headers = {
    Authorization: "Bearer " + apiKey,
    Accept: "application/json",
  };

  if (req.headers["idempotency-key"]) {
    headers["Idempotency-Key"] = req.headers["idempotency-key"];
  }

  let body;
  if (req.method !== "GET" && req.method !== "HEAD") {
    headers["Content-Type"] = "application/json";
    body =
      typeof req.body === "string"
        ? req.body
        : JSON.stringify(req.body || {});
  }

  try {
    const upstream = await fetch(url.toString(), {
      method: req.method,
      headers,
      body,
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader(
      "Content-Type",
      upstream.headers.get("content-type") || "application/json"
    );
    return res.send(text);
  } catch (err) {
    return res.status(502).json({
      error: {
        code: "proxy_error",
        message: err.message || "Proxy gagal",
      },
    });
  }
}
