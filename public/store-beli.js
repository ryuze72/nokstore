/**
 * NokStore Beli — 1 negara = 1 kartu (expand tiers) + emoji flag SMSCode
 * Override full #oList agar tidak numpuk kartu Indonesia
 */
(function () {
  if (window.__nok_beli_v3) return;
  window.__nok_beli_v3 = true;

  var expandedId = null;
  var lim = 30;
  var lastSig = "";
  var rendering = false;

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

  // Fix legacy COUNTRY_MAP: SMSCode id 7 = Indonesia (bukan Malaysia)
  function patchCountryMap() {
    try {
      if (window.COUNTRY_MAP && window.COUNTRY_MAP[7]) {
        window.COUNTRY_MAP[7] = { i: "ID", d: "+62", n: "Indonesia" };
      }
      // also state.cn
      if (window.state && window.state.cn) {
        window.state.cn[7] = "Indonesia";
        if (window.state.pref) window.state.pref[7] = "+62";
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
      // dedupe same price
      var exists = g.tiers.some(function (t) {
        return Number(t.priceIdr) === Number(r.priceIdr);
      });
      if (!exists) g.tiers.push(r);
      else {
        g.tiers.forEach(function (t) {
          if (Number(t.priceIdr) === Number(r.priceIdr) && Number(r.count) > Number(t.count)) {
            t.count = r.count;
            t.provider_id = r.provider_id || t.provider_id;
            t.catalog_product_id = r.catalog_product_id || t.catalog_product_id;
          }
        });
      }
      g.totalStock += Number(r.count || 0);
      if (Number(r.count) > 0) {
        g.minPriceIdr = Math.min(g.minPriceIdr, Number(r.priceIdr || 0));
      }
    });
    return Object.keys(map).map(function (k) {
      var g = map[k];
      // Indonesia name/flag safety
      if (Number(g.countryId) === 7) {
        g.countryName = "Indonesia";
        g.dial = g.dial || "+62";
        g.emoji = g.emoji || "🇮🇩";
      }
      g.tiers.sort(function (a, b) {
        return Number(a.priceIdr) - Number(b.priceIdr);
      });
      if (!isFinite(g.minPriceIdr))
        g.minPriceIdr = g.tiers[0] ? Number(g.tiers[0].priceIdr) : 0;
      // recompute stock from tiers only (avoid double-count on dedupe)
      g.totalStock = g.tiers.reduce(function (s, t) {
        return s + Number(t.count || 0);
      }, 0);
      g.soldOut = g.totalStock <= 0;
      g.tierCount = g.tiers.length;
      return g;
    });
  }

  function filterGroups(groups) {
    var S = window.state || {};
    var q = String(S.q || "").toLowerCase().trim();
    var list = groups.slice();

    if (q) {
      list = list.filter(function (g) {
        return (
          (g.countryName + " " + g.dial + " " + g.countryId)
            .toLowerCase()
            .indexOf(q) >= 0
        );
      });
    }

    var fav = window.favCountries || (S && S.favCountries) || {};
    if (S.favOnly) {
      list = list.filter(function (g) {
        return fav[g.countryId] || fav[String(g.countryId)];
      });
    }

    var cap = S.max === "bal" ? S.bal : Number(S.max);
    if (cap) {
      list = list.filter(function (g) {
        return g.tiers.some(function (t) {
          return Number(t.priceIdr) <= cap && Number(t.count) > 0;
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

  function openConfirm(row) {
    var S = window.state;
    if (!S) return;
    if (document.body.classList.contains("mnt-on")) {
      if (typeof window.toast === "function")
        window.toast("Toko sedang maintenance.", true);
      return;
    }
    var price = Number(row.priceIdr || 0);
    var nm = row.countryName || "Negara";
    var dl = row.dial || "";
    var bal = Number(S.bal || 0);
    var shortBy = Math.max(0, price - bal);

    S.pend = { id: row.countryId, price: price, name: nm };
    S._buyTier = {
      provider_id: row.provider_id || "",
      catalog_product_id: row.catalog_product_id
        ? Number(row.catalog_product_id)
        : undefined,
      estimate_price: price,
      costIdr: row.costIdr,
      countryId: row.countryId,
    };

    var providerLabel =
      { s1: "Provider Express (≥Rp2.101)", s2: "Provider Hemat (≤Rp2.100)", s3: "Prioritas" }[
        S.server
      ] || "SMSCode";

    var details = [
      ["Layanan", (S.svc && S.svc.name) || "—"],
      ["Negara", nm + (dl ? " (" + dl + ")" : "")],
      ["Provider", providerLabel],
      ["Harga", rp(price)],
      ["Saldo sekarang", rp(bal)],
      [
        shortBy > 0 ? "Kekurangan saldo" : "Sisa setelah beli",
        shortBy > 0 ? rp(shortBy) : rp(bal - price),
      ],
    ];

    var html = details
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

    if (shortBy > 0) {
      var topAmt = Math.max(1000, Math.ceil(shortBy / 1000) * 1000);
      html +=
        '<button type="button" class="nk-exact-topup" data-exact-topup="' +
        topAmt +
        '">Saldo kurang ' +
        rp(shortBy) +
        " — Top Up " +
        rp(topAmt) +
        "</button>";
    }

    var body = $("#bBody");
    if (body) body.innerHTML = html;
    var go = $("#bGo");
    if (go) go.disabled = shortBy > 0;

    try {
      if (typeof window.openSheet === "function") window.openSheet("sBuy");
      else {
        var sh = $("#sBuy");
        if (sh) {
          sh.classList.add("on", "show");
          sh.hidden = false;
        }
      }
    } catch (e) {}
  }

  function render() {
    if (rendering) return;
    var out = $("#oList");
    if (!out) return;
    var S = window.state;
    if (!S) return;
    if (S.loading) return;
    if (!S.rows || !S.rows.length) return;

    rendering = true;
    try {
      patchCountryMap();
      var groups = filterGroups(groupRows(S.rows));
      var meta = $("#lMeta");
      if (meta) {
        meta.textContent = groups.length
          ? groups.length + " negara · " + ((S.svc && S.svc.name) || "")
          : "Tidak ada hasil filter";
      }

      if (!groups.length) {
        out.innerHTML =
          '<div class="emp" style="padding:28px 16px;text-align:center"><b>Tidak ada negara yang cocok</b><br><small>Coba ganti filter atau provider (Hemat/Express).</small></div>';
        return;
      }

      var slice = groups.slice(0, lim);
      var html = slice
        .map(function (g) {
          var open = String(expandedId) === String(g.countryId);
          var emoji = g.emoji || (Number(g.countryId) === 7 ? "🇮🇩" : "🌐");
          var stockLabel = g.soldOut
            ? '<span class="nk-badge-habis">Habis</span>'
            : '<span class="nk-stock">' +
              Number(g.totalStock).toLocaleString("id-ID") +
              " stok</span>";
          var tierN = g.tiers.filter(function (t) {
            return Number(t.count) > 0;
          }).length;
          if (!tierN) tierN = g.tiers.length;

          var head =
            '<button type="button" class="nk-co-head" data-toggle-cid="' +
            esc(g.countryId) +
            '"><span class="nk-co-left"><span class="nk-flag-emoji">' +
            esc(emoji) +
            '</span><span class="nk-co-meta"><b>' +
            esc(g.countryName) +
            "</b><small>" +
            esc(g.dial || "") +
            "</small></span></span><span class="nk-co-right">" +
            (g.soldOut
              ? stockLabel
              : '<span class="nk-from">mulai ' + rp(g.minPriceIdr) + "</span>" + stockLabel) +
            '<span class="nk-co-chev">' +
            (open ? "▴" : "▾") +
            " " +
            tierN +
            " pilihan</span></span></button>";

          var body = "";
          if (open) {
            body =
              '<div class="nk-co-body">' +
              g.tiers
                .map(function (t) {
                  var empty = Number(t.count) <= 0;
                  return (
                    '<div class="nk-tier' +
                    (empty ? " empty" : "") +
                    '"><div><b>' +
                    rp(t.priceIdr) +
                    "</b><small>" +
                    (empty
                      ? "Habis"
                      : Number(t.count).toLocaleString("id-ID") + " avail") +
                    "</small></div>" +
                    (empty
                      ? '<button type="button" class="btn s" disabled>Habis</button>'
                      : '<button type="button" class="btn p" data-buy-tier="1" data-cid="' +
                        esc(g.countryId) +
                        '" data-cname="' +
                        esc(g.countryName) +
                        '" data-dial="' +
                        esc(g.dial) +
                        '" data-price="' +
                        esc(t.priceIdr) +
                        '" data-cost="' +
                        esc(t.costIdr) +
                        '" data-pid="' +
                        esc(t.provider_id || t.product_id || "") +
                        '" data-cpid="' +
                        esc(t.catalog_product_id || "") +
                        '">Beli</button>') +
                    "</div>"
                  );
                })
                .join("") +
              "</div>";
          }

          return (
            '<div class="nk-co-card' +
            (open ? " is-open" : "") +
            '" data-cid="' +
            esc(g.countryId) +
            '">' +
            head +
            body +
            "</div>"
          );
        })
        .join("");

      if (groups.length > lim) {
        html +=
          '<button type="button" class="btn s blk" data-more="1" style="margin:8px 0 88px">Muat lebih banyak (' +
          (groups.length - lim) +
          " lagi)</button>";
      } else {
        html += '<div style="height:88px" aria-hidden="true"></div>';
      }

      // Force replace entire list (kill native duplicate cards)
      out.innerHTML = html;
      out.setAttribute("data-beli-grouped", "1");
    } finally {
      rendering = false;
    }
  }

  function ensureCss() {
    if ($("#nk-beli-css")) return;
    var s = document.createElement("style");
    s.id = "nk-beli-css";
    s.textContent =
      ".nk-co-card{background:var(--card,rgba(255,255,255,.92));border:1px solid var(--line,rgba(0,0,0,.08));border-radius:16px;overflow:hidden;margin-bottom:10px;box-shadow:0 4px 16px -10px rgba(0,0,0,.1)}" +
      "html.dark .nk-co-card,.dark .nk-co-card{background:rgba(28,26,46,.94);border-color:rgba(255,255,255,.08)}" +
      ".nk-co-head{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px;background:0;border:0;text-align:left;cursor:pointer;color:inherit;font:inherit;-webkit-tap-highlight-color:transparent}" +
      ".nk-co-left{display:flex;align-items:center;gap:12px;min-width:0}" +
      ".nk-flag-emoji{font-size:28px;line-height:1}" +
      ".nk-co-meta b{display:block;font-weight:700;font-size:15px;letter-spacing:-.02em}" +
      ".nk-co-meta small{color:var(--muted,#6b7280);font-size:12px}" +
      ".nk-co-right{display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex:none}" +
      ".nk-from{font-weight:700;font-size:13px;color:var(--brand,#4f46e5)}" +
      ".nk-stock{font-size:11px;color:var(--muted,#6b7280)}" +
      ".nk-badge-habis{font-size:11px;font-weight:700;color:#b45309;background:#fef3c7;padding:2px 8px;border-radius:99px}" +
      ".nk-co-chev{font-size:11px;color:var(--muted,#6b7280)}" +
      ".nk-co-body{padding:0 12px 12px;display:grid;gap:8px}" +
      ".nk-tier{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(79,70,229,.06);border:1px solid rgba(0,0,0,.06)}" +
      "html.dark .nk-tier{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.06)}" +
      ".nk-tier.empty{opacity:.55}" +
      ".nk-tier b{font-size:14px}" +
      ".nk-tier small{display:block;font-size:11px;color:var(--muted,#6b7280)}" +
      "#oList{padding-bottom:8px}" +
      /* hide native stacked cards when our grouped UI is active */
      '#oList[data-beli-grouped="1"] .oc{display:none!important}';
    document.head.appendChild(s);
  }

  function onClick(ev) {
    var more = ev.target.closest("[data-more]");
    if (more) {
      lim += 30;
      lastSig = "";
      render();
      ev.stopPropagation();
      return;
    }
    var tog = ev.target.closest("[data-toggle-cid]");
    if (tog) {
      var id = tog.getAttribute("data-toggle-cid");
      expandedId = String(expandedId) === String(id) ? null : id;
      lastSig = "";
      render();
      ev.stopPropagation();
      return;
    }
    var buy = ev.target.closest("[data-buy-tier]");
    if (buy) {
      ev.stopPropagation();
      openConfirm({
        countryId: Number(buy.getAttribute("data-cid")),
        countryName: buy.getAttribute("data-cname") || "",
        dial: buy.getAttribute("data-dial") || "",
        priceIdr: Number(buy.getAttribute("data-price")),
        costIdr: Number(buy.getAttribute("data-cost")),
        provider_id: buy.getAttribute("data-pid") || "",
        catalog_product_id: buy.getAttribute("data-cpid") || "",
        count: 1,
      });
    }
  }

  function patchFetch() {
    if (window.__nok_beli_fetch) return;
    window.__nok_beli_fetch = true;
    var _f = window.fetch;
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.indexOf("/api/nokos") >= 0 && init && typeof init.body === "string") {
          var body = JSON.parse(init.body);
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
          }
        }
      } catch (e) {}
      return _f.call(this, input, init);
    };
  }

  function boot() {
    ensureCss();
    patchFetch();
    patchCountryMap();
    var out = $("#oList");
    if (out && !out.__beliBound) {
      out.__beliBound = true;
      out.addEventListener("click", onClick, true);
    }
  }

  // Re-render aggressively so native duplicate cards never stick
  setInterval(function () {
    var S = window.state;
    if (!S || S.loading) return;
    if (!S.rows || !S.rows.length) return;
    var out = $("#oList");
    if (!out) return;
    // If native still showing multiple same-country cards without our marker, force
    var sig =
      S.rows.length +
      ":" +
      (S.q || "") +
      ":" +
      (S.reg || "") +
      ":" +
      (S.max || "") +
      ":" +
      (S.sort || "") +
      ":" +
      (S.server || "") +
      ":" +
      expandedId +
      ":" +
      lim +
      ":" +
      (S.svc && S.svc.code);
    var need =
      sig !== lastSig ||
      !out.getAttribute("data-beli-grouped") ||
      out.querySelectorAll(".nk-co-card").length === 0;
    if (!need) return;
    lastSig = sig;
    render();
  }, 350);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.addEventListener("nok-app", function () {
    setTimeout(boot, 50);
    setTimeout(function () {
      lastSig = "";
    }, 200);
  });
})();
