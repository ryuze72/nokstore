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

export default function AdminOrdersPage() {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");

  async function load() {
    const sp = new URLSearchParams();
    if (status) sp.set("status", status);
    if (q) sp.set("q", q);
    const r = await fetch(`/api/admin/orders?${sp}`);
    const j = await r.json();
    setRows(j.data || []);
    setNote(j.note || "");
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refund(id: string) {
    if (!confirm("Refund & batalkan order ini?")) return;
    await fetch("/api/admin/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", id }),
    });
    load();
  }

  return (
    <AdminShell title="Order" subtitle="Riwayat pembelian nomor">
      {note && (
        <div className="ac-card" style={{ borderColor: "rgba(251,191,36,.4)" }}>
          {note}
        </div>
      )}
      <div className="ac-card">
        <div className="ac-row" style={{ marginBottom: 12 }}>
          <select className="ac-input" style={{ maxWidth: 160 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            <option value="WAIT_CODE">WAIT_CODE</option>
            <option value="OK">OK</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="REFUNDED">REFUNDED</option>
          </select>
          <input className="ac-input" style={{ maxWidth: 200 }} placeholder="Cari phone/service" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="ac-btn ac-btn-ghost ac-btn-sm" onClick={load}>
            Filter
          </button>
          <a className="ac-btn ac-btn-ghost ac-btn-sm" href="/api/admin/orders" onClick={(e) => {
            e.preventDefault();
            fetch("/api/admin/orders", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "exportCsv" }),
            }).then(async (r) => {
              const blob = await r.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "orders.csv";
              a.click();
            });
          }}>
            Export CSV
          </a>
        </div>
        {rows.length === 0 ? (
          <div className="ac-empty">Belum ada order tersimpan</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ac-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Service</th>
                  <th>Phone</th>
                  <th>Harga</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={String(o.id)}>
                    <td>{(o.user as { username?: string } | null)?.username || "—"}</td>
                    <td>{String(o.serviceName || o.service)}</td>
                    <td>+{String(o.phone || "")}</td>
                    <td>{rp(Number(o.price || 0))}</td>
                    <td>
                      <span className="ac-badge">{String(o.status)}</span>
                    </td>
                    <td>
                      {String(o.status) === "WAIT_CODE" && (
                        <button type="button" className="ac-btn ac-btn-sm ac-btn-danger" onClick={() => refund(String(o.id))}>
                          Refund
                        </button>
                      )}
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
