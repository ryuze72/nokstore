/* Face ID / WebAuthn gate for admin console */
(function () {
  function $(id) { return document.getElementById(id); }

  function b64url(buf) {
    var bytes = new Uint8Array(buf);
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromB64url(s) {
    var pad = s.length % 4 === 0 ? "" : "====".slice(s.length % 4);
    var b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function hasCred() {
    try {
      var r = await fetch("/api/admin/webauthn/register", { credentials: "include" });
      var j = await r.json();
      return !!(j && j.success && j.registered);
    } catch (e) { return false; }
  }

  async function registerFace() {
    if (!window.PublicKeyCredential) {
      alert("Browser ini tidak mendukung Face ID / biometrik. Pakai Safari atau Chrome terbaru.");
      return false;
    }
    var r = await fetch("/api/admin/webauthn/register", { credentials: "include" });
    var j = await r.json();
    if (!j.success) throw new Error(j.error || "Gagal mulai registrasi");

    var challenge = fromB64url(j.challenge);
    var userId = new TextEncoder().encode(j.userId || "admin");

    var cred = await navigator.credentials.create({
      publicKey: {
        challenge: challenge,
        rp: { name: "NokosReceh Admin", id: j.rpId },
        user: { id: userId, name: "admin", displayName: "Admin NokosReceh" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
        timeout: 60000,
        attestation: "none",
      },
    });
    if (!cred) throw new Error("Registrasi dibatalkan");

    var resp = cred.response;
    var id = b64url(cred.rawId);
    var pub = b64url(resp.getPublicKey ? resp.getPublicKey() : new ArrayBuffer(0));

    var save = await fetch("/api/admin/webauthn/register", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id, publicKey: pub }),
    });
    var sj = await save.json();
    if (!sj.success) throw new Error(sj.error || "Gagal simpan Face ID");
    return true;
  }

  async function verifyFace() {
    if (!window.PublicKeyCredential) {
      alert("Browser tidak mendukung Face ID.");
      return false;
    }
    var r = await fetch("/api/admin/webauthn/verify", { credentials: "include" });
    var j = await r.json();
    if (!j.success) {
      if (j.needRegister) return await registerFace();
      throw new Error(j.error || "Gagal mulai verifikasi");
    }

    var challenge = fromB64url(j.challenge);
    var allow = [{
      type: "public-key",
      id: fromB64url(j.credentialId),
    }];

    var assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge,
        allowCredentials: allow,
        userVerification: "required",
        timeout: 60000,
      },
    });
    if (!assertion) throw new Error("Verifikasi dibatalkan");

    var id = b64url(assertion.rawId);
    var authData = b64url(assertion.response.authenticatorData);
    var clientData = b64url(assertion.response.clientDataJSON);
    var sig = b64url(assertion.response.signature);

    var v = await fetch("/api/admin/webauthn/verify", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id, authenticatorData: authData, clientDataJSON: clientData, signature: sig }),
    });
    var vj = await v.json();
    if (!vj.success) throw new Error(vj.error || "Face ID tidak cocok");
    return true;
  }

  function showGate(msg) {
    var existing = document.getElementById("faceGate");
    if (existing) existing.remove();
    var d = document.createElement("div");
    d.id = "faceGate";
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b0919;color:#f2f0ff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:system-ui,sans-serif";
    d.innerHTML = '<div style="max-width:360px"><div style="font-size:48px;margin-bottom:12px">🔐</div><h2 style="margin:0 0 8px">Face ID Diperlukan</h2><p style="opacity:.8;margin:0 0 20px">' + (msg || "Verifikasi wajah untuk masuk admin") + '</p><button id="faceBtn" style="background:#6a3df0;color:#fff;border:0;border-radius:12px;padding:14px 28px;font-size:16px;font-weight:600;cursor:pointer">Verifikasi Face ID</button><p id="faceErr" style="color:#ff7080;margin-top:12px;min-height:20px"></p></div>';
    document.body.appendChild(d);
    document.getElementById("faceBtn").onclick = async function () {
      var err = document.getElementById("faceErr");
      err.textContent = "";
      try {
        var ok = await (await hasCred() ? verifyFace() : registerFace());
        if (ok) {
          d.remove();
          window.__adminLoggedIn = true;
          if (typeof showApp === "function") showApp(true);
          if (typeof go === "function") go("dashboard");
        }
      } catch (e) {
        err.textContent = e.message || "Gagal";
      }
    };
  }

  // Intercept login success
  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = origFetch.apply(this, arguments);
    if (url.indexOf("/api/admin/auth/login") === -1) return p;
    return p.then(function (res) {
      return res.clone().json().then(function (j) {
        if (j && j.success) {
          setTimeout(function () {
            showGate("Password benar. Sekarang verifikasi Face ID.");
          }, 200);
        }
        return res;
      }).catch(function () { return res; });
    });
  };

  // Also check on page load if already logged in
  document.addEventListener("DOMContentLoaded", function () {
    setTimeout(async function () {
      if (window.__adminLoggedIn || (typeof showApp === "function" && document.getElementById("appView") && document.getElementById("appView").style.display !== "none")) {
        try {
          var ok = await hasCred();
          if (!ok) showGate("Daftarkan Face ID dulu untuk mengunci admin.");
          else {
            // already has cred — require verify on this session too
            showGate("Verifikasi Face ID untuk melanjutkan.");
          }
        } catch (e) {}
      }
    }, 800);
  });
})();
