/**
 * NokStore Beli — fix bendera + 1 negara 1 kartu (live SMSCode)
 * Hemat/Express difilter backend (≤2100 / ≥2101)
 */
(function () {
  var expandedId = null;
  var lim = 40;
  var applying = false;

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

  /** ISO dari nama negara (fallback jika backend tak kirim iso) */
  var NAME_ISO = {
    indonesia: "id",
    malaysia: "my",
    singapore: "sg",
    thailand: "th",
    vietnam: "vn",
    philippines: "ph",
    myanmar: "mm",
    cambodia: "kh",
    laos: "la",
    india: "in",
    china: "cn",
    "hong kong": "hk",
    taiwan: "tw",
    japan: "jp",
    "south korea": "kr",
    korea: "kr",
    usa: "us",
    "united states": "us",
    "usa (virtual)": "us",
    canada: "ca",
    brazil: "br",
    mexico: "mx",
    "united kingdom": "gb",
    england: "gb",
    germany: "de",
    france: "fr",
    netherlands: "nl",
    russia: "ru",
    ukraine: "ua",
    turkey: "tr",
    "saudi arabia": "sa",
    uae: "ae",
    "united arab emirates": "ae",
    egypt: "eg",
    nigeria: "ng",
    "south africa": "za",
    kenya: "ke",
    ethiopia: "et",
    morocco: "ma",
    argentina: "ar",
    colombia: "co",
    chile: "cl",
    peru: "pe",
    australia: "au",
    "new zealand": "nz",
    poland: "pl",
    spain: "es",
    italy: "it",
    portugal: "pt",
    romania: "ro",
    bangladesh: "bd",
    pakistan: "pk",
    nepal: "np",
    "sri lanka": "lk",
    kazakhstan: "kz",
    uzbekistan: "uz",
    kyrgyzstan: "kg",
    mongolia: "mn",
    israel: "il",
    iraq: "iq",
    iran: "ir",
    afghanistan: "af",
  };

  function isoFromName(name) {
    var n = String(name || "")
      .toLowerCase()
      .replace(/\(virtual\)/g, "")
      .replace(/[^a-z\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (NAME_ISO[n]) return NAME_ISO[n];
    // partial
    for (var k in NAME_ISO) {
      if (n.indexOf(k) >= 0 || k.indexOf(n) >= 0) return NAME_ISO[k];
    }
    return "";
  }

  function fixCountryMaps(rows) {
    try {
      if (!window.COUNTRY_MAP) window.COUNTRY_MAP = {};
      var S = window.state;
      if (S) {
        if (!S.cn) S.cn = {};
        if (!S.pref) S.pref = {};
      }
      (rows || []).forEach(function (r) {
        var id = r.countryId;
        var name = r.countryName || (S && S.cn[id]) || "";
        var iso = String(r.iso || isoFromName(name) || "").toLowerCase();
        if (Number(id) === 7) {
          name = "Indonesia";
          iso = "id";
        }
        if (iso) {
          window.COUNTRY_MAP[id] = {
            i: iso,
            d: r.dial || (window.COUNTRY_MAP[id] && window.COUNTRY_MAP[id].d) || "",
            n: name || (window.COUNTRY_MAP[id] && window.COUNTRY_MAP[id].n) || "",
          };
        }
        if (S) {
          if (name) S.cn[id] = name;
          if (r.dial) S.pref[id] = r.dial;
        }
      });
      // hard fix Indo
      window.COUNTRY_MAP[7] = { i: "id", d: "+62", n: "Indonesia" };
      if (S) {
        S.cn[7] = "Indonesia";
        S.pref[7] = "+62";
      }
    } catch (e) {}
  }

  /** Satu baris termurah per negara (supaya UI native tidak numpuk) */
  function dedupeRows(rows) {
    var best = {};
    var tiers = {};
    (rows || []).forEach(function (r) {
      var id = String(r.countryId);
      if (!tiers[id]) tiers[id] = [];
      tiers[id].push(r);
      var cur = best[id];
      var price = Number(r.priceIdr || 0);
      var stock = Number(r.count || 0);
      if (!cur) {
        best[id] = r;
        return;
      }
      var curStock = Number(cur.count || 0);
      var curPrice = Number(cur.priceIdr || 0);
      // prefer in-stock cheapest
      if (stock > 0 && curStock <= 0) best[id] = r;
      else if (stock > 0 && price < curPrice) best[id] = r;
      else if (stock > 0 && price === curPrice && stock > curStock) best[id] = r;
    });
    window.state = window.state || {};
    window.state._tiersByCountry = tiers;
    return Object.keys(best).map(function (k) {
      var r = Object.assign({}, best[k]);
      var all = tiers[k] || [];
      r.count = all.reduce(function (s, x) {
        return s + Number(x.count || 0);
      }, 0);
      r._tierCount = all.length;
      return r;
    });
  }

  function patchFetch() {
    if (window.__nk_flag_fetch) return;
    window.__nk_flag_fetch = true;
    var _f = window.fetch;
    window.fetch = function (input, init) {
      var p = _f.call(this, input, init);
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.indexOf("/api/nokos") < 0 || !init || typeof init.body !== "string") return p;
        var body = JSON.parse(init.body);
        if (!body) return p;

        if (body.action === "getNumber" && window.state && window.state._buyTier) {
          var t = window.state._buyTier;
          if (t.catalog_product_id) body.catalog_product_id = t.catalog_product_id;
          if (t.provider_id) body.provider_id = t.provider_id;
          if (t.estimate_price) {
            body.estimate_price = t.estimate_price;
            body.price = t.estimate_price;
          }
          if (t.countryId) body.country = t.countryId;
          init = Object.assign({}, init, { body: JSON.stringify(body) });
          return _f.call(this, input, init);
        }

        if (body.action !== "getPrices") return p;

        return p.then(function (res) {
          return res
            .clone()
            .json()
            .then(function (json) {
              try {
                if (!json || !json.success) return res;
                var rows = null;
                if (json.data && Array.isArray(json.data.rows)) rows = json.data.rows;
                else if (Array.isArray(json.data)) rows = json.data;
                else if (Array.isArray(json.rows)) rows = json.rows;
                if (!rows || !rows.length) return res;

                fixCountryMaps(rows);
                var flat = dedupeRows(rows);
                fixCountryMaps(flat);

                // rewrite response so native UI only gets 1 card / country
                if (json.data && typeof json.data === "object" && !Array.isArray(json.data)) {
                  json.data.rows = flat;
                } else {
                  json.data = flat;
                }
                json.rows = flat;

                // also update state early
                if (window.state) {
                  window.state.rows = flat;
                  window.state._allRows = rows;
                }

                return new Response(JSON.stringify(json), {
                  status: res.status,
                  statusText: res.statusText,
                  headers: { "Content-Type": "application/json" },
                });
              } catch (e) {
                return res;
              }
            })
            .catch(function () {
              return res;
            });
        });
      } catch (e) {
        return p;
      }
    };
  }

  function openConfirmFromTier(row, tier) {
    var S = window.state;
    if (!S) return;
    var price = Number((tier && tier.priceIdr) || row.priceIdr || 0);
    var nm = row.countryName || (S.cn && S.cn[row.countryId]) || "Negara";
    var dl = row.dial || (S.pref && S.pref[row.countryId]) || "";
    var bal = Number(S.bal || 0);
    var shortBy = Math.max(0, price - bal);

    S.pend = { id: row.countryId, price: price, name: nm };
    S._buyTier = {
      provider_id: (tier && (tier.provider_id || tier.product_id)) || row.provider_id || "",
      catalog_product_id: Number(
        (tier && tier.catalog_product_id) || row.catalog_product_id || 0
      ) || undefined,
      estimate_price: price,
      costIdr: (tier && tier.costIdr) || row.costIdr,
      countryId: row.countryId,
    };

    var html =
      [
        ["Layanan", (S.svc && S.svc.name) || "—"],
        ["Negara", nm + (dl ? " (" + dl + ")" : "")],
        [
          "Provider",
          S.server === "s1"
            ? "Express (≥Rp2.101)"
            : S.server === "s2"
              ? "Hemat (≤Rp2.100)"
              : S.server || "SMSCode",
        ],
        ["Harga", rp(price)],
        ["Saldo sekarang", rp(bal)],
        [
          shortBy > 0 ? "Kekurangan saldo" : "Sisa setelah beli",
          shortBy > 0 ? rp(shortBy) : rp(bal - price),
        ],
      ]
        .map(function (d) {
          return (
            '<div class="cr"><span>' +
            esc(d[0]) +
            "</span><b>" +
            esc(d[1]) +
            "</b></div>"
          );
        })
        .join("");

    var body = $("#bBody");
    if (body) body.innerHTML = html;
    var go = $("#bGo");
    if (go) go.disabled = shortBy > 0;
    try {
      if (typeof window.openSheet === "function") window.openSheet("sBuy");
      else {
        var sh = $("#sBuy");
        if (sh) {
          sh.classList.add("on");
          sh.hidden = false;
        }
      }
    } catch (e) {}
  }

  function enhanceNativeCards() {
    var out = $("#oList");
    if (!out || !window.state) return;
    var S = window.state;
    var cards = out.querySelectorAll(".off[data-cid]");
    if (!cards.length) return;

    cards.forEach(function (card) {
      var cid = card.getAttribute("data-cid");
      var tiers =
        (S._tiersByCountry && S._tiersByCountry[cid]) ||
        (S._allRows || []).filter(function (r) {
          return String(r.countryId) === String(cid);
        });
      if (!tiers || tiers.length < 2) return;
      if (card.querySelector("[data-toggle-tiers]")) return;

      // fix flag if wrong: replace img with correct flagcdn iso
      var row = (S.rows || []).find(function (r) {
        return String(r.countryId) === String(cid);
      });
      var name = (row && row.countryName) || (S.cn && S.cn[cid]) || "";
      if (Number(cid) === 7) name = "Indonesia";
      var iso = (row && row.iso) || isoFromName(name) || (window.COUNTRY_MAP[cid] && window.COUNTRY_MAP[cid].i);
      if (iso) {
        var fl = card.querySelector("img.fl, span.fl");
        if (fl) {
          var img = document.createElement("img");
          img.className = "fl";
          img.loading = "lazy";
          img.alt = "";
          img.src = "https://flagcdn.com/w80/" + String(iso).toLowerCase() + ".png";
          fl.replaceWith(img);
        }
      }

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn s";
      btn.setAttribute("data-toggle-tiers", cid);
      btn.style.cssText = "margin-top:6px;width:100%;font-size:12px";
      btn.textContent = "Lihat " + tiers.length + " pilihan ▾";
      card.appendChild(btn);
    });
  }

  function showTiersPanel(cid) {
    var S = window.state;
    if (!S) return;
    var tiers =
      (S._tiersByCountry && S._tiersByCountry[String(cid)]) ||
      [];
    tiers = tiers.slice().sort(function (a, b) {
      return Number(a.priceIdr) - Number(b.priceIdr);
    });
    var row = (S.rows || []).find(function (r) {
      return String(r.countryId) === String(cid);
    }) || { countryId: cid, countryName: (S.cn && S.cn[cid]) || "" };

    var card = $("#oList [data-cid=\"" + cid + "\"]");
    if (!card) return;
    var old = card.querySelector(".nk-tier-panel");
    if (old) {
      old.remove();
      return;
    }
    // close other panels
    document.querySelectorAll(".nk-tier-panel").forEach(function (p) {
      p.remove();
    });

    var panel = document.createElement("div");
    panel.className = "nk-tier-panel";
    panel.style.cssText =
      "grid-column:1/-1;padding:8px 10px 12px;display:grid;gap:8px;width:100%";
    panel.innerHTML = tiers
      .map(function (t) {
        var empty = Number(t.count) <= 0;
        return (
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-radius:12px;background:rgba(79,70,229,.06)">' +
          "<div><b>" +
          rp(t.priceIdr) +
          "</b><br><small>" +
          (empty ? "Habis" : Number(t.count).toLocaleString("id-ID") + " avail") +
          "</small></div>" +
          (empty
            ? "<button class='btn s' disabled>Habis</button>"
            : "<button class='btn p' data-tier-buy='1' data-cid='" +
              esc(cid) +
              "' data-price='" +
              esc(t.priceIdr) +
              "' data-cost='" +
              esc(t.costIdr) +
              "' data-pid='" +
              esc(t.provider_id || "") +
              "' data-cpid='" +
              esc(t.catalog_product_id || "") +
              "'>Beli</button>") +
          "</div>"
        );
      })
      .join("");
    card.appendChild(panel);
  }

  function onClick(ev) {
    var tog = ev.target.closest("[data-toggle-tiers]");
    if (tog) {
      ev.preventDefault();
      ev.stopPropagation();
      showTiersPanel(tog.getAttribute("data-toggle-tiers"));
      return;
    }
    var buy = ev.target.closest("[data-tier-buy]");
    if (buy) {
      ev.preventDefault();
      ev.stopPropagation();
      var cid = buy.getAttribute("data-cid");
      var S = window.state;
      var row = (S.rows || []).find(function (r) {
        return String(r.countryId) === String(cid);
      }) || { countryId: Number(cid) };
      openConfirmFromTier(row, {
        priceIdr: Number(buy.getAttribute("data-price")),
        costIdr: Number(buy.getAttribute("data-cost")),
        provider_id: buy.getAttribute("data-pid"),
        catalog_product_id: buy.getAttribute("data-cpid"),
      });
    }
  }

  function boot() {
    patchFetch();
    var out = $("#oList");
    if (out && !out.__nkBound) {
      out.__nkBound = true;
      out.addEventListener("click", onClick, true);
      new MutationObserver(function () {
        if (applying) return;
        applying = true;
        try {
          fixCountryMaps(window.state && window.state.rows);
          enhanceNativeCards();
        } finally {
          applying = false;
        }
      }).observe(out, { childList: true, subtree: true });
    }
    // continuous flag fix
    setInterval(function () {
      if (!window.state || !window.state.rows) return;
      fixCountryMaps(window.state.rows);
      enhanceNativeCards();
    }, 1000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.addEventListener("nok-app", function () {
    setTimeout(boot, 100);
  });
})();
