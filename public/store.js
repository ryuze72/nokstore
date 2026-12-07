/* Bootstrap: Nokos live sync (Hemat=s2, Express=s1) + Reseller + dial +62 */
(function () {
  if (!document.querySelector('script[src="/admin-notify.js"]')) {
    var s = document.createElement("script");
    s.src = "/admin-notify.js";
    s.defer = true;
    document.head.appendChild(s);
  }
  if (!document.querySelector('script[src="/dep-isolate.js"]')) {
    var d = document.createElement("script");
    d.src = "/dep-isolate.js";
    d.defer = true;
    document.head.appendChild(d);
  }

  var TOKEN_KEY = "nok_token";
  var LOCAL_KEY = "nokstore_orders_v1";

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function mapServerOrder(o) {
    var cid =
      o.countryId != null
        ? o.countryId
        : o.country != null
          ? o.country
          : undefined;
    var cname = o.countryName || o.country_name || "";
    try {
      if (!cname && cid != null && window.S && S.cn && S.cn[cid]) cname = S.cn[cid];
    } catch (e) {}
    return {
      id: o.activationId || o.id,
      store_order_id: o.id,
      activation_id: o.activationId || o.activation_id,
      phone: o.phone || "",
      service: o.service || "",
      serviceName: o.serviceName || o.service || "",
      price: Number(o.price || 0),
      status: o.status || "",
      otp: o.otp || "",
      code: o.otp || o.code || "",
      countryId: cid,
      country: cid,
      countryName: cname || undefined,
      userId: o.userId || "",
      createdAt: o.createdAt || Date.now(),
      at: o.createdAt || Date.now(),
    };
  }

  async function syncOrders() {
    var token = getToken();
    if (!token) return;
    try {
      var res = await fetch("/api/nokos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-auth-token": token,
        },
        body: JSON.stringify({ action: "listMyOrders", token: token, limit: 50 }),
      });
      var json = await res.json();
      if (!json || !json.success || !Array.isArray(json.data)) return;

      var server = json.data.map(mapServerOrder);
      server.sort(function (a, b) {
        return String(b.createdAt || b.at || "").localeCompare(String(a.createdAt || a.at || ""));
      });

      try {
        var uid = (window.S && (S.uid || S.user)) ? String(S.uid || S.user).toLowerCase() : "";
        if (uid) {
          localStorage.setItem("nokstore_orders_v1:" + uid, JSON.stringify(server.slice(0, 100)));
          localStorage.removeItem(LOCAL_KEY);
        } else {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(server.slice(0, 100)));
        }
      } catch (e) {}

      try {
        window.dispatchEvent(
          new CustomEvent("nok-orders-synced", { detail: { total: server.length } })
        );
      } catch (e) {}
    } catch (e) {
      console.warn("[order-sync]", e);
    }
  }

  /**
   * Official Nokos mapping:
   *   s2 = Server Plus  = Provider Hemat
   *   s1 = Server Express = Provider Express
   * UI lama terbalik (Hemat=s1). Perbaiki tombol + default.
   */
  function fixServerMapping() {
    var seg = document.querySelector("#sgSv .seg");
    if (!seg) return false;
    var btns = seg.querySelectorAll("[data-sv]");
    if (!btns.length) return false;
    var changed = false;
    btns.forEach(function (b) {
      var t = (b.textContent || "").toLowerCase();
      var sv = b.getAttribute("data-sv");
      if (/hemat/.test(t) && sv !== "s2") {
        b.setAttribute("data-sv", "s2");
        changed = true;
      } else if (/express/.test(t) && sv !== "s1") {
        b.setAttribute("data-sv", "s1");
        changed = true;
      }
    });
    try {
      if (window.S) {
        var on = seg.querySelector(".on[data-sv]");
        if (on) {
          S.server = on.getAttribute("data-sv") || "s2";
        } else if (S.server === "s1" || !S.server) {
          // default Hemat = s2
          S.server = "s2";
          btns.forEach(function (b) {
            b.classList.toggle("on", b.getAttribute("data-sv") === "s2");
          });
        }
      }
    } catch (e) {}
    if (changed) console.info("[store] server map: Hemat=s2, Express=s1");
    return true;
  }

  function renameResellerLabels(root) {
    root = root || document.body;
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var t = node.nodeValue;
      if (!t || t.indexOf("Prioritas") === -1) continue;
      node.nodeValue = t
        .replace(/Provider Prioritas Noko/g, "Provider Reseller Noko")
        .replace(/Prioritas Noko/g, "Reseller Noko")
        .replace(/Provider Prioritas/g, "Provider Reseller");
    }
    var btn = document.getElementById("btnPrio");
    if (btn && /Prioritas/i.test(btn.textContent || "")) {
      var badge = btn.querySelector(".prio-badge");
      var badgeHtml = badge ? badge.outerHTML : "";
      btn.innerHTML = "Provider Reseller Noko" + badgeHtml;
    }
  }

  function fixIndoDial() {
    try {
      document.querySelectorAll(".dl").forEach(function (el) {
        var card = el.closest(".off") || el.parentElement;
        var txt = (card && card.textContent) || "";
        if (/indonesia/i.test(txt) && (el.textContent || "").indexOf("380") >= 0) {
          el.textContent = "+62";
        }
      });
    } catch (e) {}
    try {
      if (window.S && S.server === "s3") {
        if (!S.pref) S.pref = {};
        S.pref[1] = "+62";
        S.pref["1"] = "+62";
        if (S.cn) {
          S.cn[1] = "Indonesia";
          S.cn["1"] = "Indonesia";
        }
      }
    } catch (e) {}
  }

  function fixUndefinedCountry() {
    try {
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var node;
      while ((node = walker.nextNode())) {
        var t = node.nodeValue;
        if (!t) continue;
        if (/Negara\s*#\s*undefined/i.test(t)) {
          node.nodeValue = t.replace(/Negara\s*#\s*undefined/gi, "Negara");
        }
        if (/#undefined/i.test(t)) {
          node.nodeValue = t.replace(/#undefined/gi, "");
        }
      }
    } catch (e) {}
  }

  if (!window.__nok_reseller_fetch) {
    window.__nok_reseller_fetch = true;
    var _fetch = window.fetch;
    window.fetch = function (input, init) {
      var p = _fetch.call(this, input, init);
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.indexOf("/api/nokos") < 0 || !init || !init.body || typeof init.body !== "string") {
          return p;
        }
        var body = JSON.parse(init.body);
        if (!body || body.server !== "s3") return p;
        if (body.action !== "getCountries" && body.action !== "getPrices") return p;
        return p.then(function (res) {
          return res
            .clone()
            .json()
            .then(function (json) {
              if (!json || !json.success) return res;
              if (body.action === "getCountries" && Array.isArray(json.data)) {
                json.data = json.data
                  .filter(function (c) {
                    var n = String((c && c.name) || "").toLowerCase();
                    var pfx = String((c && (c.prefix || c.code)) || "").replace(/\D/g, "");
                    return pfx === "62" || /indonesia|indo/.test(n) || Number(c.id) === 1;
                  })
                  .map(function (c) {
                    return Object.assign({}, c, { name: "Indonesia", prefix: "62" });
                  });
                if (!json.data.length) {
                  json.data = [{ id: 1, name: "Indonesia", prefix: "62" }];
                }
              }
              if (body.action === "getPrices") {
                var rows = Array.isArray(json.data)
                  ? json.data
                  : json.data && Array.isArray(json.data.rows)
                    ? json.data.rows
                    : null;
                if (rows) {
                  rows = rows
                    .filter(function (r) {
                      return (
                        Number(r.countryId) === 1 ||
                        /indonesia/i.test(String(r.countryName || ""))
                      );
                    })
                    .map(function (r) {
                      return Object.assign({}, r, { countryName: "Indonesia" });
                    });
                  if (Array.isArray(json.data)) json.data = rows;
                  else if (json.data) json.data.rows = rows;
                }
              }
              setTimeout(fixIndoDial, 50);
              return new Response(JSON.stringify(json), {
                status: res.status,
                statusText: res.statusText,
                headers: { "Content-Type": "application/json" },
              });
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

  try {
    if (!localStorage.getItem("nok_orders_isolated_v2")) {
      localStorage.removeItem(LOCAL_KEY);
      localStorage.removeItem("nokstore_deposits_v1");
      localStorage.setItem("nok_orders_isolated_v2", "1");
    }
  } catch (e) {}

  function bootUi() {
    fixServerMapping();
    renameResellerLabels(document.body);
    fixIndoDial();
    fixUndefinedCountry();
    var n = 0;
    var iv = setInterval(function () {
      n++;
      fixServerMapping();
      if (n > 20) clearInterval(iv);
    }, 300);
    try {
      new MutationObserver(function () {
        fixServerMapping();
        renameResellerLabels(document.body);
        fixIndoDial();
        fixUndefinedCountry();
      }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      bootUi();
      setTimeout(syncOrders, 800);
    });
  } else {
    bootUi();
    setTimeout(syncOrders, 800);
  }
  window.addEventListener("focus", function () {
    setTimeout(syncOrders, 400);
  });
})();
