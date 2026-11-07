"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "../admin.css";

function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const j = await r.json();
      if (!j.success) {
        setErr(j.error || "Login gagal");
        setBusy(false);
        return;
      }
      router.replace(sp.get("next") || "/admin");
      router.refresh();
    } catch {
      setErr("Koneksi gagal");
      setBusy(false);
    }
  }

  return (
    <form className="ac-login-card" onSubmit={onSubmit}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 8 }}>
        <div className="ac-brand-mark">N</div>
        <div>
          <h1>Admin Console</h1>
          <p style={{ margin: 0 }}>NokStore · akses terbatas</p>
        </div>
      </div>

      <label className="ac-label">Username</label>
      <input
        className="ac-input"
        type="text"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="admin"
        autoFocus
        autoComplete="username"
      />

      <label className="ac-label" style={{ marginTop: 12 }}>
        Password
      </label>
      <input
        className="ac-input"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password admin"
        autoComplete="current-password"
      />

      {err && <div className="ac-error">{err}</div>}

      <button className="ac-btn ac-btn-primary" type="submit" disabled={busy}>
        {busy ? "Memverifikasi…" : "Masuk"}
      </button>

      <p style={{ textAlign: "center", marginTop: 16, fontSize: 12, color: "var(--ac-muted)" }}>
        <a href="/" style={{ color: "var(--ac-muted)" }}>
          ← Kembali ke toko
        </a>
      </p>
    </form>
  );
}

export default function AdminLoginPage() {
  return (
    <div className="ac-root">
      <div className="ac-login-wrap">
        <Suspense fallback={<div className="ac-login-card">Memuat…</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
