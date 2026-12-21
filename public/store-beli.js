/**
 * NokStore Beli — 1 negara 1 kartu, tier bisa dibeli, stok/harga live SMSCode
 */
(function () {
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

  var NAME_ISO = {
    indonesia: "id", malaysia: "my", singapore: "sg", thailand: "th",
    vietnam: "vn", philippines: "ph", india: "in", china: "cn",
    japan: "jp", "south korea": "kr", usa: "us", "united states": "us",
    "usa (virtual)": "us", canada: "ca", brazil: "br", mexico: "mx",
    "united kingdom": "gb", england: "gb", germany: "de", france: "fr",
    netherlands: "nl", russia: "ru", turkey: "tr", ethiopia: "et",
    kenya: "ke", nigeria: "ng", "south africa": "za", egypt: "eg",
    australia: "au", bangladesh: "bd", pakistan: "pk", myanmar: "mm",
    cambodia: "kh", laos: "la", "hong kong": "hk", taiwan: "tw",
    benin: "bj", mongolia: "mn", israel: "il", kazakhstan: "kz",
    uzbekistan: "uz", kyrgyzstan: "kg",
  };

  function isoFromName(name) {
    var n = String(name || "")
      .toLowerCase()
      .replace(/\(virtual\)/g, "")
      .replace(/[^a-z\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (NAME_ISO[n]) return NAME_ISO[n];
    for (var k in NAME_ISO) {
      if (n.indexOf(k) >= 0) return NAME_ISO[k];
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
        var name = r.countryName || "";
        var iso = String(r.iso || isoFromName(name) || "").toLowerCase();
        if (Number(id) === 7) {
          name = "Indonesia";
          iso = "id";
        }
        if (iso) {
          window.COUNTRY_MAP[id] = {
            i: iso,
            d: r.dial || "",
            n: name,
          };
        }
        if (S && name) {
          S.cn[id] = name;
          if (r.dial) S.pref[id] = r.dial;
        }
      });
      window.COUNTRY_MAP[7] = { i: "id", d: "+62", n: "Indonesia" };
      if (S) {
        S.cn[7] = "Indonesia";
        S.pref[7] = "+62";
      }
    } catch (e) {}
  }

  /** Group full rows by country; keep all tiers with real SMSCode stock */
  function buildTiersMap(allRows) {
    var tiers = {};
    (allRows || []).forEach(function (r) {
      var id = String(r.countryId);
      if (!tiers[id]) tiers[id] = [];
      // dedupe by catalog_product_id or costIdr
      var key = String(r.catalog_product_id || r.provider_id || r.costIdr);
      var exists = tiers[id].find(function (t) {
        return String(t.catalog_product_id || t.provider_id || t.costIdr) === key;
      });
      if (exists) {
        if (Number(r.count) > Number(exists.count)) {
          exists.count = Number(r.count);
        }
      } else {
        tiers[id].push({
          priceIdr: Number(r.priceIdr || 0),
          costIdr: Number(r.costIdr || r.priceIdr || 0),
          count: Number(r.count || 0),
          provider_id: r.provider_id ? String(r.provider_id) : "",
          catalog_product_id: r.catalog_product_id
            ? Number(r.catalog_product_id)
            : undefined,
          product_id: r.product_id,
          countryId: r.countryId,
          countryName: r.countryName,
          dial: r.dial,
          emoji: r.emoji,
          iso: r.iso,
        });
      }
    });
    Object.keys(tiers).forEach(function (id) {
      tiers[id].sort(function (a, b) {
        return a.priceIdr - b.priceIdr;
      });
    });
    return tiers;
  }

  /** One display row per country: cheapest in-stock tier; stock = that tier only */
  function dedupeRows(rows) {
    var tiers = buildTiersMap(rows);
    window.state = window.state || {};
    window.state._tiersByCountry = tiers;
    window.state._allRows = rows;

    return Object.keys(tiers).map(function (id) {
      var list = tiers[id];
      var inStock = list.filter(function (t) {
        return t.count > 0;
      });
      var pick = inStock[0] || list[0];
      // header stock = sum of available on all tiers for this country (real SMSCode available)
      var totalStock = list.reduce(function (s, t) {
        return s + (t.count > 0 ? t.count : 0);
      }, 0);
      return {
        countryId: pick.countryId,
        countryName: pick.countryName,
        service: (window.state.svc && window.state.svc.code) || "wa",
        costUsd: 0,
        count: totalStock,
        costIdr: pick.costIdr,
        priceIdr: pick.priceIdr,
        provider_id: pick.provider_id,
        quoted_price: pick.costIdr,
        catalog_product_id: pick.catalog_product_id,
        product_id: pick.product_id,
        emoji: pick.emoji,
        dial: pick.dial,
        iso: pick.iso,
        _tierCount: list.length,
      };
    });
  }

  function openBuySheet() {
    var target = document.getElementById("sBuy");
    if (!target) return;
    document.querySelectorAll(".bd.open").forEach(function (el) {
      if (el.id !== "sBuy") el.classList.remove("open");
    });
    target.classList.add("open");
  }

  function setBuyTier(tier) {
    var S = window.state;
    if (!S) return;
    S._buyTier = {
      provider_id: tier.provider_id || "",
      catalog_product_id: tier.catalog_product_id
        ? Number(tier.catalog_product_id)
        : undefined,
      estimate_price: Number(tier.priceIdr || 0),
      costIdr: Number(tier.costIdr || tier.priceIdr || 0),
      countryId: Number(tier.countryId),
    };
  }

  function openConfirmFromTier(row, tier) {
    var S = window.state;
    if (!S) return;
    if (document.body.classList.contains("mnt-on")) {
      if (typeof window.toast === "function")
        window.toast("Toko sedang maintenance.", true);
      return;
    }

    var price = Number(tier.priceIdr || row.priceIdr || 0);
    var nm =
      row.countryName ||
      (S.cn && S.cn[row.countryId]) ||
      "Negara";
    var dl = row.dial || (S.pref && S.pref[row.countryId]) || "";
    var bal = Number(S.bal || 0);
    var shortBy = Math.max(0, price - bal);

    S.pend = { id: row.countryId, price: price, name: nm };
    setBuyTier({
      provider_id: tier.provider_id,
      catalog_product_id: tier.catalog_product_id,
      priceIdr: price,
      costIdr: tier.costIdr || price,
      countryId: row.countryId,
    });

    var providerLabel =
      S.server === "s1"
        ? "Express (≥Rp2.101)"
        : S.server === "s2"
          ? "Hemat (≤Rp2.100)"
          : "SMSCode";

    var html = [
      ["Layanan", (S.svc && S.svc.name) || "—"],
      ["Negara", nm + (dl ? " (" + dl + ")" : "")],
      ["Provider", providerLabel],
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

    var body = document.getElementById("bBody");
    if (body) body.innerHTML = html;
    var go = document.getElementById("bGo");
    if (go) go.disabled = shortBy > 0;
    openBuySheet();
  }

  function patchFetch() {
    if (window.__nk_beli_fetch_v5) return;
    window.__nk_beli_fetch_v5 = true;
    var _f = window.fetch;
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.indexOf("/api/nokos") >= 0 && init && typeof init.body === "string") {
          var body = JSON.parse(init.body);

          // Inject tier product id on buy
          if (body && body.action === "getNumber" && window.state && window.state._buyTier) {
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

          if (body && body.action === "getPrices") {
            return _f.call(this, input, init).then(function (res) {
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

                    if (json.data && typeof json.data === "object" && !Array.isArray(json.data)) {
                      json.data.rows = flat;
                    } else {
                      json.data = flat;
                    }
                    json.rows = flat;
                    if (window.state) window.state.rows = flat;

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
          }
        }
      } catch (e) {}
      return _f.call(this, input, init);
    };
  }

  function enhanceNativeCards() {
    var out = $("#oList");
    if (!out || !window.state) return;
    var S = window.state;
    var cards = out.querySelectorAll(".off[data-cid]");
    if (!cards.length) return;

    cards.forEach(function (card) {
      var cid = card.getAttribute("data-cid");
      var tiers = (S._tiersByCountry && S._tiersByCountry[cid]) || [];

      // Fix flag
      var row = (S.rows || []).find(function (r) {
        return String(r.countryId) === String(cid);
      });
      var name = (row && row.countryName) || (S.cn && S.cn[cid]) || "";
      if (Number(cid) === 7) name = "Indonesia";
      var iso =
        (row && row.iso) ||
        isoFromName(name) ||
        (window.COUNTRY_MAP[cid] && window.COUNTRY_MAP[cid].i);
      if (iso) {
        var fl = card.querySelector("img.fl, span.fl");
        if (fl && fl.tagName === "IMG") {
          var want = "https://flagcdn.com/w80/" + String(iso).toLowerCase() + ".png";
          if (fl.getAttribute("src") !== want) fl.setAttribute("src", want);
        } else if (fl) {
          var img = document.createElement("img");
          img.className = "fl";
          img.loading = "lazy";
          img.alt = "";
          img.src = "https://flagcdn.com/w80/" + String(iso).toLowerCase() + ".png";
          fl.replaceWith(img);
        }
      }

      // When main Beli clicked, ensure _buyTier = cheapest for this country
      var mainBuy = card.querySelector("[data-buy]");
      if (mainBuy && !mainBuy.__nkHooked) {
        mainBuy.__nkHooked = true;
        mainBuy.addEventListener(
          "click",
          function () {
            var list = (S._tiersByCountry && S._tiersByCountry[cid]) || [];
            var pick =
              list.find(function (t) {
                return t.count > 0;
              }) || list[0];
            if (pick) {
              setBuyTier({
                provider_id: pick.provider_id,
                catalog_product_id: pick.catalog_product_id,
                priceIdr: pick.priceIdr,
                costIdr: pick.costIdr,
                countryId: Number(cid),
              });
            }
          },
          true
        );
      }

      if (tiers.length < 2) return;
      if (card.querySelector("[data-toggle-tiers]")) return;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn s";
      btn.setAttribute("data-toggle-tiers", cid);
      btn.style.cssText =
        "margin-top:8px;width:100%;grid-column:1/-1;font-size:12px;border-radius:12px";
      btn.textContent = "Lihat " + tiers.length + " pilihan ▾";
      card.appendChild(btn);
    });
  }

  function showTiersPanel(cid) {
    var S = window.state;
    if (!S) return;
    var tiers = ((S._tiersByCountry && S._tiersByCountry[String(cid)]) || []).slice();
    var card = $("#oList [data-cid=\"" + cid + "\"]");
    if (!card) return;

    var old = card.querySelector(".nk-tier-panel");
    if (old) {
      old.remove();
      return;
    }
    document.querySelectorAll(".nk-tier-panel").forEach(function (p) {
      p.remove();
    });

    var row = (S.rows || []).find(function (r) {
      return String(r.countryId) === String(cid);
    }) || { countryId: Number(cid), countryName: (S.cn && S.cn[cid]) || "" };

    var panel = document.createElement("div");
    panel.className = "nk-tier-panel";
    panel.style.cssText =
      "grid-column:1/-1;width:100%;padding:8px 0 4px;display:grid;gap:8px";

    panel.innerHTML = tiers
      .map(function (t) {
        var empty = Number(t.count) <= 0;
        return (
          '<div class="nk-tier-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(79,70,229,.07);border:1px solid rgba(0,0,0,.06)">' +
          "<div><b style=\"font-size:15px\">" +
          rp(t.priceIdr) +
          "</b><br><small style=\"color:#6b7280\">" +
          (empty
            ? "Habis"
            : Number(t.count).toLocaleString("id-ID") + " stok") +
          "</small></div>" +
          (empty
            ? '<button type="button" class="btn s" disabled>Habis</button>'
            : '<button type="button" class="btn p nk-tier-beli" ' +
              'data-tier-buy="1" ' +
              'data-cid="' +
              esc(cid) +
              '" data-cname="' +
              esc(row.countryName || "") +
              '" data-price="' +
              esc(t.priceIdr) +
              '" data-cost="' +
              esc(t.costIdr) +
              '" data-pid="' +
              esc(t.provider_id || "") +
              '" data-cpid="' +
              esc(t.catalog_product_id || "") +
              '">Beli</button>') +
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
      var S = window.state || {};
      var row = (S.rows || []).find(function (r) {
        return String(r.countryId) === String(cid);
      }) || {
        countryId: Number(cid),
        countryName: buy.getAttribute("data-cname") || "",
      };
      openConfirmFromTier(row, {
        priceIdr: Number(buy.getAttribute("data-price")),
        costIdr: Number(buy.getAttribute("data-cost")),
        provider_id: buy.getAttribute("data-pid") || "",
        catalog_product_id: buy.getAttribute("data-cpid")
          ? Number(buy.getAttribute("data-cpid"))
          : undefined,
        countryId: Number(cid),
      });
    }
  }

  function boot() {
    patchFetch();
    var out = $("#oList");
    if (out && !out.__nkBoundV5) {
      out.__nkBoundV5 = true;
      // capture phase so we beat native handlers
      out.addEventListener("click", onClick, true);
      document.addEventListener(
        "click",
        function (ev) {
          if (ev.target.closest("[data-tier-buy]")) onClick(ev);
        },
        true
      );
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
  }

  setInterval(function () {
    if (!window.state || !window.state.rows) return;
    fixCountryMaps(window.state.rows);
    enhanceNativeCards();
  }, 1200);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.addEventListener("nok-app", function () {
    setTimeout(boot, 80);
  });
})();
