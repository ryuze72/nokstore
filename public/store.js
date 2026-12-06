/* Bootstrap: order sync + Reseller Noko label/Indonesia-only UI */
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
    return {
      id: o.activationId || o.id,
      store_order_id: o.id,
      activation_id: o.activationId,
      phone: o.phone || "",
      service: o.service || "",
      serviceName: o.serviceName || o.service || "",
      price: Number(o.price || 0),
      status: o.status || "",
      otp: o.otp || "",
      code: o.otp || "",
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

  /** Ganti label Prioritas → Reseller Noko di UI */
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

  /** Intercept getCountries/getPrices s3: pastikan hanya Indonesia */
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
                    return Object.assign({}, c, {
                      name: c.name || "Indonesia",
                      prefix: c.prefix && c.prefix !== "-" ? c.prefix : "62",
                    });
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
                  rows = rows.filter(function (r) {
                    return Number(r.countryId) === 1 || /indonesia/i.test(String(r.countryName || ""));
                  });
                  if (!rows.length && Array.isArray(json.data) === false && json.data) {
                    // keep empty — server should send Indo only after deploy
                  }
                  if (Array.isArray(json.data)) json.data = rows;
                  else if (json.data) json.data.rows = rows;
                }
              }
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
    renameResellerLabels(document.body);
    try {
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          m.addedNodes &&
            m.addedNodes.forEach(function (n) {
              if (n.nodeType === 1) renameResellerLabels(n);
            });
        });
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
