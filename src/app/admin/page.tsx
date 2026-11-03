"use client";

import { useEffect, useState } from "react";

type Settings = {
  markupPct: number;
  minDeposit: number;
  maxDeposit: number;
  depositStep: number;
  presets: number[];
  defaultServer: "s1" | "s2";
  announcement: string;
  maintenance: boolean;
  siteName: string;
  depositNote: string;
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
      if (sessionStorage.getItem("nok_admin") === "1") setAuthed(true);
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
        ...s,
        presets,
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
      "Tersimpan. Agar permanen: copy JSON di bawah → Vercel env STORE_SETTINGS → Redeploy."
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
            Password admin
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
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 20 }}>Pengaturan Toko</h1>
          <button type="button" onClick={logout} style={{ ...btn, background: "#334155" }}>
            Keluar
          </button>
        </div>

        <label style={label}>Nama toko</label>
        <input
          style={input}
          value={s.siteName}
          onChange={(e) => setS({ ...s, siteName: e.target.value })}
        />

        <label style={label}>Markup toko (%)</label>
        <input
          style={input}
          type="number"
          min={0}
          max={100}
          value={s.markupPct}
          onChange={(e) => setS({ ...s, markupPct: Number(e.target.value) })}
        />
        <p style={hint}>0 = tanpa markup ekstra. Fee ByFast diatur di dashboard gateway.</p>

        <label style={label}>Min deposit (Rp)</label>
        <input
          style={input}
          type="number"
          min={1000}
          step={1000}
          value={s.minDeposit}
          onChange={(e) => setS({ ...s, minDeposit: Number(e.target.value) })}
        />

        <label style={label}>Max deposit (Rp)</label>
        <input
          style={input}
          type="number"
          min={1000}
          step={1000}
          value={s.maxDeposit}
          onChange={(e) => setS({ ...s, maxDeposit: Number(e.target.value) })}
        />

        <label style={label}>Nominal cepat (pisah koma)</label>
        <input
          style={input}
          value={presetsText}
          onChange={(e) => setPresetsText(e.target.value)}
          placeholder="10000, 25000, 50000"
        />

        <label style={label}>Server default</label>
        <select
          style={input}
          value={s.defaultServer}
          onChange={(e) =>
            setS({ ...s, defaultServer: e.target.value === "s1" ? "s1" : "s2" })
          }
        >
          <option value="s2">s2 · Plus (hemat)</option>
          <option value="s1">s1 · Express</option>
        </select>

        <label style={label}>Pengumuman (banner)</label>
        <input
          style={input}
          value={s.announcement}
          onChange={(e) => setS({ ...s, announcement: e.target.value })}
          placeholder="Opsional"
        />

        <label style={label}>
          <input
            type="checkbox"
            checked={s.maintenance}
            onChange={(e) => setS({ ...s, maintenance: e.target.checked })}
            style={{ marginRight: 8 }}
          />
          Mode maintenance (nonaktifkan beli)
        </label>

        <label style={label}>Catatan top-up</label>
        <input
          style={input}
          value={s.depositNote}
          onChange={(e) => setS({ ...s, depositNote: e.target.value })}
        />

        {err && <p style={{ color: "#f87171", fontSize: 13 }}>{err}</p>}
        {msg && <p style={{ color: "#4ade80", fontSize: 13 }}>{msg}</p>}

        <button type="submit" disabled={busy} style={{ ...btn, width: "100%", marginTop: 12 }}>
          {busy ? "Menyimpan..." : "Simpan"}
        </button>

        <div style={{ marginTop: 20 }}>
          <p style={hint}>JSON permanen → env STORE_SETTINGS:</p>
          <textarea
            readOnly
            value={JSON.stringify(s)}
            style={{
              ...input,
              fontFamily: "monospace",
              fontSize: 11,
              minHeight: 90,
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
