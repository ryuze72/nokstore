import { nokosFetch, sellPrice } from "../lib/nokos.js";
import { verifyToken, getBearer } from "../lib/auth.js";
import { getOrHydrateUser } from "../lib/store.js";
import { ok, err, handleOptions } from "../lib/http.js";

const MARKUP = Number(process.env.MARKUP_PCT || 25);

function requireUser(req, res) {
  const payload = verifyToken(getBearer(req));
  if (!payload) {
    err(res, 401, "Unauthorized — silakan login/daftar ulang");
    return null;
  }
  const user = getOrHydrateUser(payload);
  if (!user || user.status === "blocked") {
    err(res, 401, "Unauthorized");
    return null;
  }
  return user;
}

export default async function handler(req, res) {
  if (handleOptions(req, res)) return;
  if (req.method !== "GET") return err(res, 405, "Method not allowed");

  const user = requireUser(req, res);
  if (!user) return;

  const url = new URL(req.url, "http://x");
  const action = url.searchParams.get("action") || "list";

  try {
    if (action === "list") {
      const q = url.searchParams.get("q") || "";
      const path = q
        ? `/services?q=${encodeURIComponent(q)}&limit=100`
        : `/services?limit=100`;
      const json = await nokosFetch(path);
      const list = (json.data || []).map((s) => ({
        id: s.id,
        name: s.name || s.title || s.slug,
        slug: s.slug,
        category: s.category || null,
      }));
      return ok(res, { items: list, markup_pct: MARKUP });
    }

    if (action === "offers") {
      const serviceId = url.searchParams.get("service_id");
      const provider = url.searchParams.get("provider") || "provider_1";
      const country = url.searchParams.get("country_code") || "6";
      if (!serviceId) return err(res, 400, "service_id wajib");
      const json = await nokosFetch(
        `/services/${encodeURIComponent(serviceId)}/offers?provider=${encodeURIComponent(
          provider
        )}&country_code=${encodeURIComponent(country)}`
      );
      const offers = (json.data || []).map((o) => ({
        ...o,
        provider_price: o.price,
        sell_price: sellPrice(o.price, MARKUP),
        markup_pct: MARKUP,
      }));
      return ok(res, { items: offers });
    }

    return err(res, 404, "Not found");
  } catch (e) {
    return err(res, e.status || 502, e.message || "Gagal ambil layanan");
  }
}
