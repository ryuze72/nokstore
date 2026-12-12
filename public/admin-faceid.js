/* Face ID 2FA for admin — uses public faceid endpoints */
(function () {
  function b64url(buf) {
    var bytes = new Uint8Array(buf);
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64url(s) {
    s = String(s || "");
    var pad = s.length % 4 === 0 ? "" : "====".slice(s.length % 4);
    var b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function saveToken(tok) {
    if (!tok) return;
    try {
      localStorage.setItem("nx_admin_token", tok);
      sessionStorage.setItem("nx_admin_token", tok);
    } catch (e) {}
  }

  async function hasCred() {
    var r = await fetch("/api/faceid/register", { credentials: "include" });
    var j = await r.json();
    return !!(j && j.registered);
  }

  async function verifyFace() {
    if (!window.PublicKeyCredential) throw new Error("Browser tidak mendukung Face ID. Pakai Safari.");
    var r = await fetch("/api/faceid/verify", { credentials: "include" });
    var j = await r.json();
    if (!j.success) {
      if (j.needRegister) throw new Error("Belum ada Face ID. Daftar di /faceluid.html");
      throw new Error(j.error || "Gagal mulai Face ID");
    }
    var assertion = await navigator.credentials.get({
      publicKey: {
        challenge: fromB64url(j.challenge),
        rpId: j.rpId || location.hostname,
        allowCredentials: [{ type: "public-key", id: fromB64url(j.credentialId) }],
        userVerification: "required",
        timeout: 60000,
      },
    });
    if (!assertion) throw new Error("Dibatalkan");
    var v = await fetch("/api/faceid/verify", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: b64url(assertion.rawId),
        authenticatorData: b64url(assertion.response.authenticatorData),
        clientDataJSON: b64url(assertion.response.clientDataJSON),
        signature: b64url(assertion.response.signature),
      }),
    });
    var vj = await v.json();
    if (!vj.success) throw new Error(vj.error || "Face ID tidak cocok");
    saveToken(vj.token);
    return true;
  }

  function showGate(msg) {
    var existing = document.getElementById("faceGate");
    if (existing) existing.remove();
    var d = document.createElement("div");
    d.id = "faceGate";
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b0919;color:#f2f0ff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:system-ui,sans-serif";
    d.innerHTML = '<div style="max-width:380px"><div style="font-size:48px;margin-bottom:12px">🔐</div><h2 style="margin:0 0 8px">Verifikasi Face ID</h2><p id="gateMsg" style="opacity:.8;margin:0 0 16px">' + (msg || "Scan Face ID untuk masuk") + '</p><button id="faceBtn" style="background:#6a3df0;color:#fff;border:0;border-radius:12px;padding:14px 28px;font-size:16px;font-weight:600;cursor:pointer;width:100%">Scan Face ID</button><p id="faceErr" style="color:#ff7080;margin-top:12px;min-height:20px"></p></div>';
    document.body.appendChild(d);

    document.getElementById("faceBtn").onclick = async function () {
      var err = document.getElementById("faceErr");
      err.textContent = "";
      try {
        await verifyFace();
        d.remove();
        window.__adminLoggedIn = true;
        if (typeof showApp === "function") showApp(true);
        if (typeof go === "function") go("dashboard");
      } catch (e) {
        err.textContent = e.message || "Gagal";
      }
    };
  }

  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/admin/auth/login") === -1 && url.indexOf("/api/auth") === -1) return p;
    return p.then(function (res) {
      return res.clone().json().then(function (j) {
        if (j && j.token) saveToken(j.token);
        if (j && j.success && (j.isAdmin || j.needFaceId || (j.user && j.user.role === "admin"))) {
          setTimeout(function () {
            showGate("Password benar. Scan Face ID untuk masuk.");
          }, 200);
        }
        return res;
      }).catch(function () { return res; });
    });
  };
})();
