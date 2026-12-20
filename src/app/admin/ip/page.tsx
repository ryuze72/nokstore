"use client";

import { useCallback, useEffect, useState } from "react";
import "../admin.css";

type Data = {
  enabled: boolean;
  ips: string[];
  currentIp: string;
  currentAllowed: boolean;
};

export default function AdminIpPage() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [manualIp, setManualIp] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setErr("");
    try {
      const r = await fetch("/api/admin/ip", { credentials: "include" });
      const j = await r.json();
      if (!j.success) {
        setErr(j.error || "Gagal muat");
        return;
      }
      setData(j.data);
    } catch {
      setErr("Gagal jaringan");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const r = await fetch("/api/admin/ip", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!j.success) {
        setErr(j.error || "Gagal");
        return;
      }
      if (j.message) setMsg(j.message);
      if (j.data) setData((d) => ({ ...(d || ({} as Data)), ...j.data }));
      await load();
    } catch {
      setErr("Gagal jaringan");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ac-root" style={{ minHeight: "100vh", padding: 24 }}>
      <div style={{ maxWidth: 560, margin: "0 auto" }}>
        <div className="ac-login-card" style={{ textAlign: "left" }}>
          <h1 style={{ marginBottom: 4 }}>Kunci IP Admin</h1>
          <p style={{ marginBottom: 16 }}>
            Hanya IP yang terdaftar yang boleh buka console & API admin.
          </p>

          {err && <div className="ac-error">{err}</div>}
          {msg && (
            <div
              className="ac-error"
              style={{
                color: "#0f7d56",
                background: "rgba(16,168,112,.13)",
                borderColor: "rgba(16,168,112,.28)",
              }}
            >
              {msg}
            </div>
          )}

          {!data ? (
            <div className="ac-empty">Memuat…</div>
          ) : (
            <>
              <div className="ac-card" style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 13, opacity: 0.7 }}>IP kamu sekarang</div>
                <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>
                  {data.currentIp}
                </div>
                <div style={{ fontSize: 13, marginTop: 8 }}>
                  Status kunci:{" "}
                  <strong style={{ color: data.enabled ? "#e0254a" : "#0f7d56" }}>
                    {data.enabled ? "AKTIF" : "NONAKTIF"}
                  </strong>
                </div>
              </div>

              <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
                <button
                  type="button"
                  className="ac-btn ac-btn-primary ac-btn-block"
                  disabled={busy}
                  onClick={() => void act({ action: "add-current" })}
                >
                  + Kunci IP ini ({data.currentIp})
                </button>

                {!data.enabled ? (
                  <button
                    type="button"
                    className="ac-btn ac-btn-primary ac-btn-block"
                    disabled={busy}
                    onClick={() => void act({ action: "enable" })}
                    style={{ background: "#e0254a" }}
                  >
                    Aktifkan kunci IP
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ac-btn ac-btn-block"
                    disabled={busy}
                    onClick={() => void act({ action: "disable" })}
                  >
                    Nonaktifkan kunci IP
                  </button>
                )}
              </div>

              <label className="ac-label">Tambah IP manual</label>
              <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
                <input
                  className="ac-input"
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                  placeholder="contoh 103.xx.xx.xx"
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="ac-btn ac-btn-primary"
                  disabled={busy || !manualIp.trim()}
                  onClick={() => {
                    void act({ action: "add", ip: manualIp.trim() });
                    setManualIp("");
                  }}
                >
                  Tambah
                </button>
              </div>

              <h2 style={{ fontSize: 15, marginBottom: 8 }}>IP terdaftar</h2>
              {data.ips.length === 0 ? (
                <div className="ac-empty">Belum ada IP. Tambah IP dulu sebelum aktifkan kunci.</div>
              ) : (
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {data.ips.map((ip) => (
                    <li
                      key={ip}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 12px",
                        borderRadius: 10,
                        background: "rgba(255,255,255,.04)",
                        marginBottom: 8,
                      }}
                    >
                      <span>
                        {ip}
                        {ip === data.currentIp ? " · (sekarang)" : ""}
                      </span>
                      <button
                        type="button"
                        className="ac-btn ac-btn-sm"
                        disabled={busy}
                        onClick={() => void act({ action: "remove", ip })}
                      >
                        Hapus
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <p style={{ fontSize: 12, opacity: 0.65, marginTop: 16 }}>
                Peringatan: jika kunci aktif dan IP kamu tidak ada di list, kamu terkunci dari
                admin. Simpan minimal 1 IP cadangan (rumah/HP).
              </p>

              <p className="ac-login-back" style={{ marginTop: 12 }}>
                <a href="/nkr-x7f3k9m2">← Kembali ke console</a>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
