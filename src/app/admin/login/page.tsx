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
      router.replace(sp.get("next") || "/nkr-x7f3k9m2");
      router.refresh();
    } catch {
      setErr("Koneksi gagal");
      setBusy(false);
    }
  }

  return (
    <form className="ac-login-card" onSubmit={onSubmit}>
      <h1>Admin Console</h1>
      <p>NokStore · akses terbatas</p>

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

      <label className="ac-label">Password</label>
      <input
        className="ac-input"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password admin"
        autoComplete="current-password"
      />

      {err && <div className="ac-error">{err}</div>}

      <button className="ac-btn ac-btn-primary ac-btn-block" type="submit" disabled={busy}>
        {busy ? "Memverifikasi…" : "Masuk"}
      </button>

      <p className="ac-login-back">
        <a href="/">← Kembali ke toko</a>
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
