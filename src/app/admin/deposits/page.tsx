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
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <AdminShell title="Deposit" subtitle="QRIS KiPay · riwayat deposit user">
      {err && <div className="ac-error">{err}</div>}
      {warn && (
        <div className="ac-card" style={{ borderColor: "rgba(217,119,6,.35)" }}>
          <strong style={{ color: "var(--ac-warn)" }}>Peringatan</strong>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--ac-muted)" }}>{warn}</p>
        </div>
      )}

      <div className="ac-card">
        <div className="ac-row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0 }}>Deposit internal (KiPay)</h2>
            <p style={{ fontSize: 13, color: "var(--ac-muted)", margin: "6px 0 0" }}>
              Source deposit lokal: <strong>{source || "—"}</strong>
            </p>
          </div>
          <button type="button" className="ac-btn ac-btn-ghost ac-btn-sm" onClick={load}>
            Refresh
          </button>
        </div>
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
