/**
 * NokStore Beli v4 — force 1 negara 1 kartu + bendera emoji dari SMSCode
 * Hemat ≤2100 · Express ≥2101 (backend). Live SMSCode.
 */
(function () {
  // allow reload of script on new deploys
  window.__nok_beli_v4 = true;

  var expandedId = null;
  var lim = 40;
  var lastHtmlSig = "";
  var busy = false;

  function $(s, r) {
    return (r || document).querySelector(s);
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function rp(n) {
    return "Rp" + Number(n || 0).toLocaleString("id-ID");
  }

  function patchMaps() {
    try {
      // SMSCode country id 7 = Indonesia (legacy map thought Malaysia)
      if (window.COUNTRY_MAP) {
        window.COUNTRY_MAP[7] = { i: "ID", d: "+62", n: "Indonesia" };
      }
      if (window.state) {
        if (!window.state.cn) window.state.cn = {};
        if (!window.state.pref) window.state.pref = {};
        // rebuild cn/pref/emoji from rows
        (window.state.rows || []).forEach(function (r) {
          if (r.countryName) window.state.cn[r.countryId] = r.countryName;
          if (r.dial) window.state.pref[r.countryId] = r.dial;
        });
        window.state.cn[7] = "Indonesia";
        window.state.pref[7] = "+62";
      }
    } catch (e) {}
  }

  function groupRows(rows) {
    var map = {};
    (rows || []).forEach(function (r) {
      var id = String(r.countryId);
      if (!map[id]) {
        map[id] = {
          countryId: r.countryId,
          countryName: r.countryName || "Negara " + id,
          dial: r.dial || "",
          emoji: r.emoji || "",
          tiers: [],
          totalStock: 0,
          minPriceIdr: Infinity,
        };
      }
      var g = map[id];
      if (r.countryName) g.countryName = r.countryName;
      if (r.emoji) g.emoji = r.emoji;
      if (r.dial) g.dial = r.dial;
      var price = Number(r.priceIdr || 0);
      var found = null;
      for (var i = 0; i < g.tiers.length; i++) {
        if (Number(g.tiers[i].priceIdr) === price) {
          found = g.tiers[i];
          break;
        }
      }
      if (found) {
        if (Number(r.count) > Number(found.count)) {
          found.count = r.count;
          found.provider_id = r.provider_id || found.provider_id;
          found.catalog_product_id = r.catalog_product_id || found.catalog_product_id;
          found.costIdr = r.costIdr || found.costIdr;
        }
      } else {
        g.tiers.push({
          priceIdr: price,
          costIdr: Number(r.costIdr || price),
          count: Number(r.count || 0),
          provider_id: r.provider_id,
          catalog_product_id: r.catalog_product_id,
          product_id: r.product_id,
        });
      }
    });
    return Object.keys(map).map(function (k) {
      var g = map[k];
      if (Number(g.countryId) === 7) {
        g.countryName = "Indonesia";
        g.dial = "+62";
        g.emoji = g.emoji || "🇮🇩";
      }
      g.tiers.sort(function (a, b) {
        return a.priceIdr - b.priceIdr;
      });
      g.totalStock = g.tiers.reduce(function (s, t) {
        return s + Number(t.count || 0);
      }, 0);
      var inStock = g.tiers.filter(function (t) {
        return t.count > 0;
      });
      g.minPriceIdr = inStock.length
        ? inStock[0].priceIdr
        : g.tiers[0]
          ? g.tiers[0].priceIdr
          : 0;
      g.soldOut = g.totalStock <= 0;
      return g;
    });
  }

  function filterGroups(groups) {
    var S = window.state || {};
    var q = String(S.q || "").toLowerCase().trim();
    var list = groups.slice();
    if (q) {
      list = list.filter(function (g) {
        return (g.countryName + " " + g.dial + " " + g.countryId)
          .toLowerCase()
          .includes(q);
      });
    }
    var fav = window.favCountries || {};
    if (S.favOnly) {
      list = list.filter(function (g) {
        return fav[g.countryId] || fav[String(g.countryId)];
      });
    }
    var cap = S.max === "bal" ? S.bal : Number(S.max);
    if (cap) {
      list = list.filter(function (g) {
        return g.tiers.some(function (t) {
          return t.priceIdr <= cap && t.count > 0;
        });
      });
    }
    list.sort(function (a, b) {
      if (a.soldOut !== b.soldOut) return a.soldOut ? 1 : -1;
      if (Number(a.countryId) === 7) return -1;
      if (Number(b.countryId) === 7) return 1;
      if (S.sort === "stock") return b.totalStock - a.totalStock;
      return a.minPriceIdr - b.minPriceIdr;
    });
    return list;
  }

  function ensureCss() {
    if ($("#nk-beli-css")) return;
    var s = document.createElement("style");
    s.id = "nk-beli-css";
    s.textContent =
      '#oList[data-nk-g="1"] > *:not(.nk-co-card):not([data-more]):not(.emp){display:none!important}' +
      ".nk-co-card{background:var(--card,#fff);border:1px solid rgba(0,0,0,.08);border-radius:16px;overflow:hidden;margin-bottom:10px;box-shadow:0 4px 14px -10px rgba(0,0,0,.12)}