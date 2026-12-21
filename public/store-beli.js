/**
 * NokStore — halaman Beli: gabung negara kembar + expand tiers (SMSCode live)
 * Tidak mengubah tab/fitur lain. Hanya meng-override #oList rendering.
 */
(function () {
  if (window.__nok_beli_v2) return;
  window.__nok_beli_v2 = true;

  var expandedId = null;
  var lim = 24;
  var lastSig = "";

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
      g.tiers.push(r);
      g.totalStock += Number(r.count || 0);
      if (Number(r.count) > 0) {
        g.minPriceIdr = Math.min(g.minPriceIdr, Number(r.priceIdr || 0));
      }
    });
    return Object.keys(map).map(function (k) {
      var g = map[k];
      g.tiers.sort(function (a, b) {
        return Number(a.priceIdr) - Number(b.priceIdr);
      });
      if (!isFinite(g.minPriceIdr)) g.minPriceIdr = g.tiers[0] ? Number(g.tiers[0].priceIdr) : 0;
      g.soldOut = g.totalStock <= 0;
      g.tierCount = g.tiers.length;
      return g;
    });
  }

  function filterGroups(groups) {
    var S = window.state || {};
    var q = String(S.q || "").toLowerCase().trim();
    var list = groups.slice();

    // region filter — soft match by name if getCountryRegion exists
    if (S.reg && S.reg !== "all" && typeof window.getCountryRegion === "function") {
      list = list.filter(function (g) {
        try {
          return window.getCountryRegion(g.countryId, g.countryName) === S.reg;
        } catch (e) {
          return true;
        }
      });
    }

    if (q) {
      list = list.filter(function (g) {
        return (
          (g.countryName + " " + g.dial + " " + g.countryId)
            .toLowerCase()
            .indexOf(q) >= 0
        );
      });
    }

    if (S.favOnly && S.favCountries) {
      list = list.filter(function (g) {
        return S.favCountries[g.countryId] || S.favCountries[String(g.countryId)];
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

  function flagHtml(g) {
    if (g.emoji) return '<span class="nk-flag-emoji">' + esc(g.emoji) + "</span>";
    return '<span class="nk-flag-emoji">🌐</span>';
  }

  function render() {
    var out = $("#oList");
    if (!out) return;
    var S = window.state;
    if (!S) return;

    // Only takeover on buy tab if visible
    var buyTab = $("#tBuy, [data-tab=beli], #vBuy");
    // always manage oList content when rows present

    var groups = filterGroups(groupRows(S.rows || []));
    var meta = $("#lMeta");

    if (S.loading) {
      if (meta) meta.textContent = "Memuat stok live SMSCode…";
      return; // keep native skeleton if loading
    }

    if (meta) {
      meta.textContent = groups.length
        ? groups.length + " negara · " + (S.svc && S.svc.name ? S.svc.name : "")
        : S.fail
          ? "Gagal memuat"
          : "Tidak ada hasil filter";
    }

    if (S.fail && !groups.length) {
      out.innerHTML =
        '<div class="emp" style="padding:28px 16px;text-align:center">' +
        "<b>Gagal memuat katalog</b><br><small>" +
        esc(S.fail) +
        '</small><br><button class="btn p" id="bRetry" style="margin-top:12px">Coba lagi</button></div>';
      return;
    }

    if (!groups.length) {
      out.innerHTML =
        '<div class="emp" style="padding:28px 16px;text-align:center">' +
        "<b>Tidak ada negara yang cocok</b><br><small>Coba ganti kawasan, pencarian, atau filter harga.</small></div>";
      return;
    }

    var slice = groups.slice(0, lim);
    var html = slice
      .map(function (g) {
        var open = String(expandedId) === String(g.countryId);
        var stockLabel = g.soldOut
          ? '<span class="nk-badge-habis">Habis</span>'
          : '<span class="nk-stock">' + Number(g.totalStock).toLocaleString("id-ID") + " stok</span>";
        var tiersInStock = g.tiers.filter(function (t) {
          return Number(t.count) > 0;
        });
        var tierN = tiersInStock.length || g.tiers.length;
        var head =
          '<button type="button" class="nk-co-head' +
          (g.soldOut ? " sold" : "") +
          (open ? " open" : "") +
          '" data-toggle-cid="' +
          esc(g.countryId) +
          '">' +
          '<span class="nk-co-left">' +
          flagHtml(g) +
          '<span class="nk-co-meta"><b>' +
          esc(g.countryName) +
          "</b><small>" +
          esc(g.dial || "") +
          "</small></span></span>" +
          '<span class="nk-co-right">' +
          (g.soldOut
            ? stockLabel
            : '<span class="nk-from">mulai ' +
              rp(g.minPriceIdr) +
              "</span>" +
              stockLabel) +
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
                  '">' +
                  "<div><b>" +
                  rp(t.priceIdr) +
                  "</b><small>" +
                  (empty ? "Habis" : Number(t.count).toLocaleString("id-ID") + " avail") +
                  "</small></div>" +
                  (empty
                    ? '<button type="button" class="btn s" disabled>Habis</button>'
                    : '<button type="button" class="btn p" data-buy-tier="1" data-cid="' +
                      esc(g.countryId) +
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
          (g.soldOut ? " is-sold" : "") +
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
      html += '<div style="height:88px"></div>';
    }

    out.innerHTML = html;
  }

  function ensureCss() {
    if ($("#nk-beli-css")) return;
    var s = document.createElement("style");
    s.id = "nk-beli-css";
    s.textContent =
      ".nk-co-card{background:var(--card,rgba(255,255,255,.9));border:1px solid var(--line,rgba(0,0,0,.08));border-radius:16px;overflow:hidden;margin-bottom:10px;box-shadow:0 4px 16px -10px rgba(0,0,0,.12)}" +
      "html.dark .nk-co-card,.dark .nk-co-card{background:rgba(30,28,48,.92);border-color:rgba(255,255,255,.08)}" +
      ".nk-co-head{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 14px;background:transparent;border:0;text-align:left;cursor:pointer;color:inherit;font:inherit}" +
      ".nk-co-left{display:flex;align-items:center;gap:12px;min-width:0}" +
      ".nk-flag-emoji{font-size:28px;line-height:1}" +
      ".nk-co-meta b{display:block;font-weight:700;font-size:15px;letter-spacing:-.02em}" +
      ".nk-co-meta small{color:var(--muted,#6b7280);font-size:12px}" +
      ".nk-co-right{display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex:none}" +
      ".nk-from{font-weight:700;font-size:13px;color:var(--brand,#4f46e5)}" +
      ".nk-stock{font-size:11px;color:var(--muted,#6b7280)}" +
      ".nk-badge-habis{font-size:11px;font-weight:700;color:#b45309;background:#fef3c7;padding:2px 8px;border-radius:99px}" +
      "html.dark .nk-badge-habis{background:#78350f;color:#fde68a}" +
      ".nk-co-chev{font-size:11px;color:var(--muted,#6b7280);margin-top:2px}" +
      ".nk-co-body{padding:0 12px 12px;display:grid;gap:8px;animation:nkCoIn .18s ease}" +
      "@keyframes nkCoIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}" +
      ".nk-tier{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:var(--soft,rgba(79,70,229,.06));border:1px solid var(--line,rgba(0,0,0,.06))}" +
      ".nk-tier.empty{opacity:.55}" +
      ".nk-tier b{font-size:14px}" +
      ".nk-tier small{display:block;font-size:11px;color:var(--muted,#6b7280)}" +
      ".nk-co-card.is-sold{opacity:.85}" +
      "#oList{padding-bottom:12px}";
    document.head.appendChild(s);
  }

  function onClick(ev) {
    var more = ev.target.closest("[data-more]");
    if (more) {
      lim += 24;
      render();
      return;
    }
    var tog = ev.target.closest("[data-toggle-cid]");
    if (tog) {
      var id = tog.getAttribute("data-toggle-cid");
      expandedId = String(expandedId) === String(id) ? null : id;
      render();
      return;
    }
    var buy = ev.target.closest("[data-buy-tier]");
    if (buy) {
      var S = window.state;
      if (!S || !S.rows) return;
      var cid = buy.getAttribute("data-cid");
      var price = Number(buy.getAttribute("data-price"));
      var cost = Number(buy.getAttribute("data-cost"));
      var pid = buy.getAttribute("data-pid") || "";
      var cpid = buy.getAttribute("data-cpid") || "";
      var row =
        S.rows.find(function (r) {
          return (
            String(r.countryId) === String(cid) &&
            (String(r.provider_id || "") === pid ||
              String(r.catalog_product_id || "") === cpid ||
              Number(r.priceIdr) === price)
          );
        }) ||
        S.rows.find(function (r) {
          return String(r.countryId) === String(cid) && Number(r.priceIdr) === price;
        });
      if (!row) {
        row = {
          countryId: Number(cid),
          priceIdr: price,
          costIdr: cost,
          count: 1,
          provider_id: pid,
          catalog_product_id: cpid ? Number(cpid) : undefined,
          service: S.svc && S.svc.code,
        };
      }
      // enrich name from group
      try {
        if (typeof window.openBuyConfirm === "function") {
          window.openBuyConfirm(row);
        } else {
          // fallback: set pend + click native flow via synthetic
          S.pend = {
            id: row.countryId,
            price: row.priceIdr,
            name: row.countryName || "",
            provider_id: row.provider_id,
            catalog_product_id: row.catalog_product_id,
            costIdr: row.costIdr,
          };
          var sheet = $("#sBuy, #buySheet");
          if (sheet) sheet.classList.add("on");
        }
      } catch (e) {
        console.warn("[beli]", e);
      }
      // Stash selected tier for order API
      S._buyTier = {
        provider_id: pid,
        catalog_product_id: cpid ? Number(cpid) : undefined,
        estimate_price: price,
        costIdr: cost,
        countryId: Number(cid),
      };
    }
  }

  // Patch apiNokos getNumber body to include catalog_product_id from _buyTier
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
            init = Object.assign({}, init, { body: JSON.stringify(body) });
          }
          // Attach countries from getPrices into state for names
          if (body && body.action === "getPrices") {
            return _f.call(this, input, init).then(function (res) {
              return res
                .clone()
                .json()
                .then(function (json) {
                  try {
                    if (json && json.success && json.data && Array.isArray(json.data.countries)) {
                      window.state = window.state || {};
                      window.state._scCountries = json.data.countries;
                    }
                    // Prefer rows from API (already flat)
                    if (json && json.success && json.data && Array.isArray(json.data.rows)) {
                      // ensure countryName on rows
                    }
                  } catch (e) {}
                  return res;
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

  function boot() {
    ensureCss();
    patchFetch();
    var out = $("#oList");
    if (out && !out.__beliBound) {
      out.__beliBound = true;
      out.addEventListener("click", onClick, true);
    }
    // Re-render after native renderCountryOffers paints
    var obs = new MutationObserver(function () {
      var S = window.state;
      if (!S || S.loading) return;
      var sig =
        (S.rows && S.rows.length) +
        ":" +
        (S.q || "") +
        ":" +
        (S.reg || "") +
        ":" +
        (S.max || "") +
        ":" +
        expandedId +
        ":" +
        lim;
      if (sig === lastSig) return;
      // debounce slightly
      clearTimeout(window.__beliT);
      window.__beliT = setTimeout(function () {
        lastSig = sig;
        render();
      }, 30);
    });
    if (out) obs.observe(out, { childList: true, subtree: true });

    setInterval(function () {
      var S = window.state;
      if (!S || S.loading) return;
      if (S.rows && S.rows.length) render();
    }, 2000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  window.addEventListener("nok-app", function () {
    setTimeout(boot, 100);
    setTimeout(render, 500);
  });
})();
