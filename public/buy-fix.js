/** Pastikan product_id / catalog_product_id ikut saat beli (SMSCode wajib) */
(function () {
  function num(v) {
    var n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }

  function resolveIds(pend) {
    pend = pend || {};
    var productId = num(pend.product_id);
    var catalogProductId = num(pend.catalog_product_id);
    var providerId = pend.provider_id ? String(pend.provider_id) : undefined;
    if (!productId && providerId && /^\d+$/.test(providerId)) productId = Number(providerId);

    if (!productId && !catalogProductId) {
      try {
        var S = window.state || {};
        var tiers = (S._tiersByCountry && S._tiersByCountry[String(pend.id)]) || [];
        var pick =
          tiers.find(function (x) {
            return Number(x.count) > 0 && (x.product_id || x.provider_id || x.catalog_product_id);
          }) || tiers[0];
        if (pick) {
          productId = num(pick.product_id) || (pick.provider_id && /^\d+$/.test(String(pick.provider_id)) ? Number(pick.provider_id) : undefined);
          catalogProductId = num(pick.catalog_product_id);
          providerId = pick.provider_id ? String(pick.provider_id) : productId ? String(productId) : providerId;
        }
      } catch (e) {}
    }
    if (!productId && !catalogProductId) {
      try {
        var rows = (window.state && window.state.rows) || [];
        var row = rows.find(function (r) {
          return String(r.countryId) === String(pend.id) && (r.product_id || r.catalog_product_id || r.provider_id);
        });
        if (row) {
          productId = num(row.product_id) || (row.provider_id && /^\d+$/.test(String(row.provider_id)) ? Number(row.provider_id) : undefined);
          catalogProductId = num(row.catalog_product_id);
          providerId = row.provider_id ? String(row.provider_id) : providerId;
        }
      } catch (e) {}
    }
    return { productId: productId, catalogProductId: catalogProductId, providerId: providerId };
  }

  function patchOpenBuyConfirm() {
    var orig = window.openBuyConfirm;
    if (typeof orig !== "function" || orig.__nkBuyFix) return;
    window.openBuyConfirm = function (row) {
      row = row || {};
      var r = orig.apply(this, arguments);
      try {
        var S = window.state || {};
        if (S.pend) {
          var productId = num(row.product_id) || (row.provider_id && /^\d+$/.test(String(row.provider_id)) ? Number(row.provider_id) : undefined);
          var catalogProductId = num(row.catalog_product_id);
          if (productId) S.pend.product_id = productId;
          if (catalogProductId) S.pend.catalog_product_id = catalogProductId;
          if (row.provider_id) S.pend.provider_id = String(row.provider_id);
          else if (productId) S.pend.provider_id = String(productId);
          if (row.costIdr != null) S.pend.costIdr = Number(row.costIdr);
        }
      } catch (e) {}
      return r;
    };
    window.openBuyConfirm.__nkBuyFix = true;
  }

  function patchFetch() {
    if (window.__nk_buy_fetch_fix) return;
    window.__nk_buy_fetch_fix = true;
    var orig = window.fetch;
    if (!orig) return;
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.indexOf("/api/nokos") !== -1 && init && typeof init.body === "string") {
          var body;
          try {
            body = JSON.parse(init.body);
          } catch (e) {
            body = null;
          }
          if (body && body.action === "getNumber") {
            var hasPid = body.product_id || body.catalog_product_id || body.provider_id;
            if (!hasPid) {
              var S = window.state || {};
              var pend = S.pend || {};
              var ids = resolveIds(pend);
              if (ids.productId) body.product_id = ids.productId;
              if (ids.catalogProductId) body.catalog_product_id = ids.catalogProductId;
              if (ids.providerId) body.provider_id = ids.providerId;
              if (!body.estimate_price && pend.price) body.estimate_price = pend.price;
              if (!body.quoted_price && (pend.costIdr || pend.price)) body.quoted_price = pend.costIdr || pend.price;
              init = Object.assign({}, init, { body: JSON.stringify(body) });
            }
          }
        }
      } catch (e) {}
      return orig.call(this, input, init);
    };
  }

  function boot() {
    patchOpenBuyConfirm();
    patchFetch();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  setInterval(patchOpenBuyConfirm, 1500);
})();
