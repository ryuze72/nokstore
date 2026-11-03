"use client";

import { useEffect, useState } from "react";

type Settings = {
  markup_pct: number;
  min_deposit: number;
  presets: number[];
  site_name: string;
  deposit_note: string;
};

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [s, setS] = useState<Settings | null>(null);
  const [presetsText, setPresetsText] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const ok = sessionStorage.getItem("nok_admin") === "1";
      if (ok) setAuthed(true);
    }
  }, []);

  useEffect(() => {
    if (!authed) return;
    (async () => {
      const r = await fetch("/api/settings");
      const j = await r.json();
      if (j.success) {
        setS(j.data);
        setPresetsText((j.data.presets || []).join(", "));
      }
    })();
  }, [authed]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    // verify by attempting a no-op save with password
    const r = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Password salah");
      return;
    }
    sessionStorage.setItem("nok_admin", "1");
    setAuthed(true);
    setS(j.data);
    setPresetsText((j.data.presets || []).join(", "));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setBusy(true);
    setMsg("");
    setErr("");
    const presets = presetsText
      .split(/[,\s]+/)
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const r = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: password || "arga",
        markup_pct: Number(s.markup_pct),
        min_deposit: Number(s.min_deposit),
        presets,
        site_name: s.site_name,
        deposit_note: s.deposit_note,
      }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.success) {
      setErr(j.error || "Gagal simpan");
      return;
    }
    setS(j.data);
    setPresetsText((j.data.presets || []).join(", "));
    setMsg(
      "Tersimpan. Salin JSON di bawah ke env STORE_SETTINGS di Vercel agar permanen setelah redeploy."
    );
  }

  function logout() {
    sessionStorage.removeItem("nok_admin");
    setAuthed(false);
    setPassword("");
  }

  if (!authed) {
    return (
      <div style={wrap}>
        <form onSubmit={login} style={card}>
          <h1 style={{ margin: "0 0 8px", fontSize: 20 }}>Admin NokStore</h1>
          <p style={{ color: "#94a3b8", fontSize: 13, marginBottom: 16 }}>
            Masukkan password admin
          </p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            style={input}
            autoFocus
          />
          {err && <p style={{ color: "#f87171", fontSize: 13 }}>{err}</p>}
          <button type="submit" disabled={busy} style={btn}>
            {busy ? "..." : "Masuk"}
          </button>
        </form>
      </div>
    );
  }

  if (!s) {
    return (
      <div style={wrap}>
        <p style={{ color: "#94a3b8" }}>Memuat...</p>
      </div>
    );
  }

  return (
    <div style={wrap}>
      <form onSubmit={save} style={{ ...card, maxWidth: 480 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>Pengaturan Toko</h1>
          <button type="button" onClick={logout} style={{ ...btn, background: "#334155" }}>
            Keluar
          </button>
        </div>

        <label style={label}>Nama toko</label>
        <input
          style={input}
          value={s.site_name}
          onChange={(e) => setS({ ...s, site_name: e.target.value })}
        />

        <label style={label}>Markup toko (%)</label>
        <input
          style={input}
          type="number"
          min={0}
          max={100}
          step={1}
          value={s.markup_pct}
          onChange={(e) => setS({ ...s, markup_pct: Number(e.target.value) })}
        />
        <p style={hint}>
          0 = tanpa markup. Fee admin ByFast diatur di dashboard gateway, jangan double.
        </p>

        <label style={label}>Minimal deposit (Rp)</label>
        <input
          style={input}
          type="number"
          min={1000}
          step={1000}
          value={s.min_deposit}
          onChange={(e) => setS({ ...s, min_deposit: Number(e.target.value) })}
        />

        <label style={label}>Nominal cepat (pisahkan koma)</label>
        <input
          style={input}
          value={presetsText}
          onChange={(e) => setPresetsText(e.target.value)}
          placeholder="10000, 20000, 50000"
        />
        <p style={hint}>Contoh: 10000, 25000, 50000, 100000</p>

        <label style={label}>Catatan top-up</label>
        <input
          style={input}
          value={s.deposit_note}
          onChange={(e) => setS({ ...s, deposit_note: e.target.value })}
        />

        {err && <p style={{ color: "#f87171", fontSize: 13 }}>{err}</p>}
        {msg && <p style={{ color: "#4ade80", fontSize: 13 }}>{msg}</p>}

        <button type="submit" disabled={busy} style={{ ...btn, width: "100%", marginTop: 12 }}>
          {busy ? "Menyimpan..." : "Simpan"}
        </button>

        <div style={{ marginTop: 20 }}>
          <p style={hint}>JSON untuk env STORE_SETTINGS (permanen):</p>
          <textarea
            readOnly
            value={JSON.stringify(s)}
            style={{
              ...input,
              fontFamily: "monospace",
              fontSize: 11,
              minHeight: 80,
              resize: "vertical",
            }}
            onFocus={(e) => e.target.select()}
          />
        </div>

        <p style={{ ...hint, marginTop: 16 }}>
          <a href="/" style={{ color: "#60a5fa" }}>
            ← Kembali ke toko
          </a>
        </p>
      </form>
    </div>
  );
}

const wrap: React.CSSProperties = {
  minHeight: "100vh",
  background: "#0b1220",
  color: "#e2e8f0",
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "center",
  padding: "32px 16px",
  fontFamily: "system-ui, sans-serif",
};

const card: React.CSSProperties = {
  background: "#111827",
  border: "1px solid #1e293b",
  borderRadius: 16,
  padding: 24,
  width: "100%",
  maxWidth: 400,
};

const input: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "#0b1220",
  border: "1px solid #334155",
  borderRadius: 10,
  padding: "10px 12px",
  color: "#e2e8f0",
  fontSize: 14,
  marginBottom: 8,
};

const label: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  color: "#94a3b8",
  marginTop: 12,
  marginBottom: 4,
};

const hint: React.CSSProperties = {
  fontSize: 11,
  color: "#64748b",
  margin: "0 0 4px",
};

const btn: React.CSSProperties = {
  background: "#2563eb",
  color: "#fff",
  border: "none",
  borderRadius: 10,
  padding: "10px 16px",
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  marginTop: 8,
};
