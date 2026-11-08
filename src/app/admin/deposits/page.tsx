"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

function rp(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function AdminDepositsPage() {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [source, setSource] = useState("");
  const [byfast, setByfast] = useState<Record<string, unknown>[]>([]);
  const [warn, setWarn] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    setErr("");
    setWarn("");
    try {
      const r = await fetch("/api/admin/deposits");
      const j = await r.json();
      if (!j.success) {
        setErr(j.error || "Gagal muat deposit");
        setRows([]);
      } else {
        setRows(j.data || []);
        setSource(j.source || "");
        if (j.warning) setWarn(String(j.warning));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Network error");
    }

    try {
      const b = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "byfastPaid" }),
      });
      const bj = await b.json();
      if (bj.success) setByfast(bj.data || []);
      else if (bj.error) setWarn((w) => (w ? w + " · " : "") + "ByFast: " + bj.error);
    } catch {
      setWarn((w) => (w ? w + " · " : "") + "ByFast tidak terjangkau");
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <AdminShell title="Deposit" subtitle="QRIS ByFast · konfirmasi manual ke user">
      {err && <div className="ac-error">{err}</div>}
      {warn && (
        <div className="ac-card" style={{ borderColor: "rgba(217,119,6,.35)" }}>
          <strong style={{ color: "var(--ac-warn)" }}>Peringatan</strong>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--ac-muted)" }}>{warn}</p>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--ac-muted)" }}>
            Cek env <code>BYFAST_API_TOKEN</code> / <code>BYFAST_API_BASE</code> di Vercel. Kredit
            user tetap bisa lewat menu User.
          </p>
        </div>
      )}

      <div className="ac-card">
        <div className="ac-row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Transaksi ByFast (paid)</h2>
          <button type="button" className="ac-btn ac-btn-ghost ac-btn-sm" onClick={load}>
            Refresh
          </button>
        </div>
        <p style={{ fontSize: 13, color: "var(--ac-muted)", margin: "8px 0 12px" }}>
          Cek pembayaran masuk di sini, lalu kredit user di menu User. Source deposit lokal:{" "}
          <strong>{source || "—"}</strong>
        </p>
        {byfast.length === 0 ? (
          <div className="ac-empty">Belum ada data ByFast / token belum valid</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ac-table">
              <thead>
                <tr>
                  <th>Trx</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Waktu</th>
                </tr>
              </thead>
              <tbody>
                {byfast.map((t, i) => (
                  <tr key={String(t.trx_id || t.id || i)}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {String(t.trx_id || t.id || "—")}
                    </td>
                    <td>{rp(Number(t.amount || 0))}</td>
                    <td>
                      <span className="ac-badge ok">{String(t.status)}</span>
                    </td>
                    <td style={{ color: "var(--ac-muted)", fontSize: 12 }}>
                      {String(t.created_at || t.paid_at || "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="ac-card">
        <h2>Deposit internal</h2>
        {rows.length === 0 ? (
          <div className="ac-empty">Belum ada record deposit di database</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ac-table">
              <thead>
                <tr>
                  <th>Trx</th>
                  <th>User</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={String(r.id || r.trxId)}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                      {String(r.trxId || r.id)}
                    </td>
                    <td>
                      {(r.user as { username?: string } | null)?.username ||
                        String(r.userId || "—")}
                    </td>
                    <td>{rp(Number(r.amount || 0))}</td>
                    <td>
                      <span
                        className={`ac-badge ${
                          String(r.status) === "PAID" || String(r.status) === "MANUAL"
                            ? "ok"
                            : String(r.status) === "PENDING"
                              ? "warn"
                              : "bad"
                        }`}
                      >
                        {String(r.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
