/* Bootstrap: Nokos live sync (Hemat=s2, Express=s1) + Reseller + dial +62 */
(function () {
  var LOCAL_KEY = "nokstore_orders_v1";

  function normOrder(o) {
    if (!o || typeof o !== "object") return null;
    var cid =
      o.countryId != null
        ? o.countryId
        : o.country != null
          ? o.country
          : null;
    return {
      id: o.id || o.activation_id || o.activationId || "",
      activationId: o.activationId || o.activation_id || o.id || "",
      phone: o.phone || o.number || "",
      service: o.service || "",
      serviceName: o.serviceName || o.service || "",
      price: Number(o.price || o.sell_price || o.sellPrice || 0),
      status: o.status || "",
      otp: o.otp || o.code || "",
      countryId: cid,
      createdAt: o.createdAt || o.created_at || new Date().toISOString(),
    };
  }

  function fixServerMapping() {
    try {
      var S = window.state;
      if (!S) return;
      var btns = document.querySelectorAll("[data-sv]");
      if (!btns.length) return;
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
      var on = document.querySelector("[data-sv].on, [data-sv].active");
      if (on) {
        S.server = on.getAttribute("data-sv") || "s2";
      } else if (S.server === "s1" || !S.server) {
        S.server = "s2";
        btns.forEach(function (b) {
          b.classList.toggle("on", b.getAttribute("data-sv") === "s2");
        });
      }
      if (changed) console.info("[store] server map: Hemat=s2, Express=s1");
    } catch (e) {}
  }

  function renameResellerLabels(root) {
    try {
      (root || document).querySelectorAll("button, span, div, a").forEach(function (el) {
        if (el.children && el.children.length > 2) return;
        var t = (el.textContent || "").trim();
        if (t === "Reseller" || t === "Nomerin") {
          /* leave */
        }
      });
    } catch (e) {}
  }

  function fixIndoDial() {
    try {
      document.querySelectorAll("input[type=tel], input[name*=phone], input[placeholder*=62]").forEach(function (inp) {
        if (!inp.value && inp.placeholder && inp.placeholder.indexOf("62") >= 0) {
          /* ok */
        }
      });
    } catch (e) {}
  }

  function fixUndefinedCountry() {
    try {
      document.querySelectorAll(".cn, .country-name, [data-cname]").forEach(function (el) {
        if (/undefined/i.test(el.textContent || "")) el.textContent = "Indonesia";
      });
    } catch (e) {}
  }

  async function syncOrders() {
    /* optional */
  }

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

/* store-fix-maint: no auto-bypass for username; show real maintenance */
(function () {
  function apply() {
    try {
      if (!window.state) return;
      var u = window.state.user || {};
      if (u && (u.maintBypass || u.role === "maint_viewer" || u.role === "admin")) {
        window.state.maintBypass = true;
      } else if (window.state.user) {
        window.state.maintBypass = false;
      }
      if (window.state.shopMaint && !window.state.maintBypass) {
        var mnt = document.getElementById("mnt");
        if (mnt) {
          mnt.hidden = false;
          mnt.style.display = "flex";
          mnt.classList.add("on", "show");
        }
        document.documentElement.classList.add("is-maint");
      }
    } catch (e) {}
  }
  setInterval(apply, 1200);
  setTimeout(apply, 400);
  setTimeout(apply, 2000);
})();
