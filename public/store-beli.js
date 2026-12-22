/**
 * NokStore Beli — 1 negara = 1 kartu
 * Ketuk negara / "Lihat N pilihan" → deretan tier (harga+stok) di bawah
 * Tiap tombol Beli order product_id SMSCode yang benar
 */
(function () {
  var applying = false;
  var openCid = null;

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
    indonesia: "id",
    malaysia: "my",
    singapore: "sg",
    thailand: "th",
    vietnam: "vn",
    philippines: "ph",
    india: "in",
    china: "cn",
    japan: "jp",
    "south korea": "kr",
    usa: "us",
    "united states": "us",
    canada: "ca",
    brazil: "br",
    mexico: "mx",
    "united kingdom": "gb",
    germany: "de",
    france: "fr",
    netherlands: "nl",
    russia: "ru",
    turkey: "tr",
    ethiopia: "et",
    kenya: "ke",
    nigeria: "ng",
    "south africa": "za",
    egypt: "eg",
    australia: "au",
    bangladesh: "bd",
    pakistan: "pk",
    myanmar: "mm",
    cambodia: "kh",
    laos: "la",
    "hong kong": "hk",
    taiwan: "tw",
    benin: "bj",
    mongolia: "mn",
    israel: "il",
    kazakhstan: "kz",
    uzbekistan: "uz",
    kyrgyzstan: "kg",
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
          window.COUNTRY_MAP[id] = { i: iso, d: r.dial || "", n: name };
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

  function buildTiersMap(allRows) {
    var tiers = {};
    (allRows || []).forEach(function (r) {
      var id = String(r.countryId);
      if (!tiers[id]) tiers[id] = [];
      var price = Number(r.priceIdr || 0);
      var cost = Number(r.costIdr || r.quoted_price || price || 0);
      var count = Number(r.count != null ? r.count : r.stock || 0);
      var pid = r.product_id || r.provider_id || "";
      var cpid = r.catalog_product_id;
      // unique key: product_id preferred
      var key = String(pid || cpid || cost) + ":" + cost;
      var exists = tiers[id].find(function (t) {
        return t._key === key;
      });
      if (exists) {
        if (count > exists.count) exists.count = count;
        return;
      }
      tiers[id].push({
        _key: key,
        priceIdr: price,
        costIdr: cost,
        count: count,
        product_id: r.product_id ? Number(r.product_id) : undefined,
        provider_id: pid ? String(pid) : "",
        catalog_product_id: cpid ? Number(cpid) : undefined,
        countryId: Number(r.countryId),
        countryName: r.countryName || "",
        operator_name: r.operator_name || "",
        score: Number(r.score || 0),
      });
    });
    Object.keys(tiers).forEach(function (id) {
      tiers[id].sort(function (a, b) {
        return a.costIdr - b.costIdr;
      });
    });
    return tiers;
  }

  function dedupeRows(rows) {
    var tiers = buildTiersMap(rows);
    var S = window.state || {};
    S._tiersByCountry = tiers;
    window.state = S;
    return Object.keys(tiers).map(function (id) {
      var list = tiers[id];
      var inStock = list.filter(function (t) {
        return t.count > 0;
      });
      var pick = inStock[0] || list[0];
      var totalStock = list.reduce(function (s, t) {
        return s + (t.count || 0);
      }, 0);
      return Object.assign({}, pick, {
        countryId: Number(id),
        countryName: pick.countryName,
        priceIdr: pick.priceIdr,
        costIdr: pick.costIdr,
        count: totalStock,
        stock: totalStock,
        _tierCount: list.length,
      });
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
      product_id: tier.product_id ? Number(tier.product_id) : undefined,
      provider_id: tier.provider_id || (tier.product_id ? String(tier.product_id) : ""),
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
      tier.countryName ||
      (S.cn && S.cn[row.countryId || tier.countryId]) ||
      "Negara";
    var cid = Number(row.countryId || tier.countryId);
    var dl = row.dial || (S.pref && S.pref[cid]) || "";
    var bal = Number(S.bal || 0);
    var shortBy = Math.max(0, price - bal);

    S.pend = { id: cid, price: price, name: nm };
    setBuyTier({
      product_id: tier.product_id,
      provider_id: tier.provider_id || (tier.product_id ? String(tier.product_id) : ""),
      catalog_product_id: tier.catalog_product_id,
      priceIdr: price,
      costIdr: tier.costIdr || price,
      countryId: cid,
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
    if (window.__nk_beli_fetch_v6) return;
    window.__nk_beli_fetch_v6 = true;
    var _f = window.fetch;
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : input && input.url;
        if (url && /\/api\/nokos/.test(url) && init && init.body) {
          var body;
          try {
            body = JSON.parse(init.body);
          } catch (e) {
            body = null;
          }
          if (body && body.action === "getNumber") {
            var T = (window.state && window.state._buyTier) || {};
            if (T.product_id) body.product_id = Number(T.product_id);
            if (T.provider_id) body.provider_id = String(T.provider_id);
            if (T.catalog_product_id)
              body.catalog_product_id = Number(T.catalog_product_id);
            if (T.estimate_price) body.estimate_price = Number(T.estimate_price);
            if (T.costIdr) body.quoted_price = Number(T.costIdr);
            init = Object.assign({}, init, { body: JSON.stringify(body) });
          }
          if (body && body.action === "getPrices") {
            return _f.call(this, input, init).then(function (res) {
              return res
                .clone()
                .json()
                .then(function (json) {
                  try {
                    var rows =
                      (json && json.data && json.data.rows) ||
                      json.rows ||
                      [];
                    if (rows.length) {
                      fixCountryMaps(rows);
                      var flat = dedupeRows(rows);
                      // keep FULL rows in state for tiers; native list uses deduped
                      if (window.state) {
                        window.state._allRows = rows;
                        window.state.rows = rows; // full for tier map
                        // native render often reads state.rows — leave full;
                        // enhance will group visually
                      }
                      if (json.data) json.data.rows = rows;
                      json.rows = rows;
                    }
                  } catch (e) {}
                  return new Response(JSON.stringify(json), {
                    status: res.status,
                    headers: { "Content-Type": "application/json" },
                  });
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

  function closeAllPanels(exceptCid) {
    document.querySelectorAll("[data-tier-panel]").forEach(function (p) {
      var cid = p.getAttribute("data-tier-panel");
      if (exceptCid != null && String(cid) === String(exceptCid)) return;
      p.remove();
    });
    document.querySelectorAll("[data-toggle-tiers]").forEach(function (b) {
      var cid = b.getAttribute("data-toggle-tiers");
      if (exceptCid != null && String(cid) === String(exceptCid)) return;
      var n = Number(b.getAttribute("data-n") || 0);
      b.textContent = n > 0 ? "Lihat " + n + " pilihan ▾" : "Lihat pilihan ▾";
    });
  }

  function showTiersPanel(cid) {
    var S = window.state || {};
    var card = document.querySelector('.off[data-cid="' + cid + '"]');
    if (!card) return;

    var existing = card.querySelector('[data-tier-panel="' + cid + '"]');
    if (existing) {
      existing.remove();
      openCid = null;
      var btn = card.querySelector("[data-toggle-tiers]");
      if (btn) {
        var n = Number(btn.getAttribute("data-n") || 0);
        btn.textContent = n > 0 ? "Lihat " + n + " pilihan ▾" : "Lihat pilihan ▾";
      }
      return;
    }

    closeAllPanels(cid);

    var tiers =
      (S._tiersByCountry && S._tiersByCountry[String(cid)]) || [];
    if (!tiers.length && S.rows) {
      // rebuild from rows if missing
      S._tiersByCountry = buildTiersMap(S.rows);
      tiers = S._tiersByCountry[String(cid)] || [];
    }
    if (!tiers.length) {
      if (typeof window.toast === "function")
        window.toast("Belum ada pilihan harga untuk negara ini", true);
      return;
    }

    var panel = document.createElement("div");
    panel.setAttribute("data-tier-panel", cid);
    panel.style.cssText =
      "margin-top:10px;display:flex;flex-direction:column;gap:8px;width:100%;";

    panel.innerHTML = tiers
      .map(function (t) {
        var sold = !(t.count > 0);
        var stockLabel = sold
          ? "Habis"
          : Number(t.count).toLocaleString("id-ID") + " avail";
        return (
          '<div class="tier-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:color-mix(in srgb, var(--surface) 88%, transparent);border:1px solid color-mix(in srgb, var(--line) 80%, transparent);">' +
          '<div style="min-width:0;flex:1">' +
          '<div style="font-weight:700;font-size:14px">' +
          esc(rp(t.priceIdr)) +
          "</div>" +
          '<div style="font-size:12px;opacity:.7;margin-top:2px">' +
          esc(stockLabel) +
          (t.operator_name ? " · " + esc(t.operator_name) : "") +
          "</div></div>" +
          (sold
            ? '<button type="button" class="btn s" disabled style="opacity:.5">Habis</button>'
            : '<button type="button" class="btn or" data-tier-buy="1" data-cid="' +
              esc(cid) +
              '" data-price="' +
              esc(t.priceIdr) +
              '" data-cost="' +
              esc(t.costIdr) +
              '" data-pid="' +
              esc(t.product_id || t.provider_id || "") +
              '" data-cpid="' +
              esc(t.catalog_product_id || "") +
              '" data-cname="' +
              esc(t.countryName || "") +
              '">Beli</button>') +
          "</div>"
        );
      })
      .join("");

    card.appendChild(panel);
    openCid = String(cid);

    var btn = card.querySelector("[data-toggle-tiers]");
    if (btn) btn.textContent = "Sembunyikan ▴";
  }

  function enhanceNativeCards() {
    var out = $("#oList");
    if (!out || !window.state) return;
    var S = window.state;

    // Always rebuild tier map from full rows
    if (S.rows && S.rows.length) {
      S._tiersByCountry = buildTiersMap(S.rows);
    }

    var cards = out.querySelectorAll(".off[data-cid]");
    if (!cards.length) return;

    cards.forEach(function (card) {
      var cid = card.getAttribute("data-cid");
      var tiers = (S._tiersByCountry && S._tiersByCountry[cid]) || [];
      var n = tiers.length;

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
          var want =
            "https://flagcdn.com/w80/" + String(iso).toLowerCase() + ".png";
          if (fl.getAttribute("src") !== want) fl.setAttribute("src", want);
        }
      }

      // Header stock text: total avail
      var totalStock = tiers.reduce(function (s, t) {
        return s + (t.count || 0);
      }, 0);
      var stockEl = card.querySelector(".st, .stock, [data-stock]");
      if (stockEl && totalStock > 0) {
        // don't force rewrite if layout unknown
      }

      // Main Beli → cheapest in-stock with product_id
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
                product_id: pick.product_id,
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

      // Toggle button — always show if ada ≥1 tier
      if (n < 1) return;
      if (card.querySelector("[data-toggle-tiers]")) {
        var existing = card.querySelector("[data-toggle-tiers]");
        existing.setAttribute("data-n", String(n));
        if (String(openCid) !== String(cid)) {
          existing.textContent = "Lihat " + n + " pilihan ▾";
        }
        return;
      }

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn s";
      btn.setAttribute("data-toggle-tiers", cid);
      btn.setAttribute("data-n", String(n));
      btn.textContent = "Lihat " + n + " pilihan ▾";
      btn.style.cssText =
        "margin-top:8px;width:100%;font-size:13px;font-weight:700";
      card.appendChild(btn);
    });
  }

  function onClick(ev) {
    var buy = ev.target.closest("[data-tier-buy]");
    if (buy) {
      ev.preventDefault();
      ev.stopPropagation();
      var cid = buy.getAttribute("data-cid");
      var S = window.state || {};
      var row =
        (S.rows || []).find(function (r) {
          return String(r.countryId) === String(cid);
        }) || {
          countryId: Number(cid),
          countryName: buy.getAttribute("data-cname") || "",
        };
      openConfirmFromTier(row, {
        priceIdr: Number(buy.getAttribute("data-price")),
        costIdr: Number(buy.getAttribute("data-cost")),
        product_id: buy.getAttribute("data-pid")
          ? Number(buy.getAttribute("data-pid"))
          : undefined,
        provider_id: buy.getAttribute("data-pid") || "",
        catalog_product_id: buy.getAttribute("data-cpid")
          ? Number(buy.getAttribute("data-cpid"))
          : undefined,
        countryId: Number(cid),
        countryName: buy.getAttribute("data-cname") || "",
      });
      return;
    }

    var tog = ev.target.closest("[data-toggle-tiers]");
    if (tog) {
      ev.preventDefault();
      ev.stopPropagation();
      showTiersPanel(tog.getAttribute("data-toggle-tiers"));
      return;
    }
  }

  function boot() {
    patchFetch();
    var out = $("#oList");
    if (out && !out.__nkBoundV6) {
      out.__nkBoundV6 = true;
      out.addEventListener("click", onClick, true);
      document.addEventListener("click", onClick, true);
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
    enhanceNativeCards();
  }

  setInterval(function () {
    if (!window.state || !window.state.rows) return;
    fixCountryMaps(window.state.rows);
    enhanceNativeCards();
  }, 1500);

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.addEventListener("nok-app", function () {
    setTimeout(boot, 80);
  });
})();
