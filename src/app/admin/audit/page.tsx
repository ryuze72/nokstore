"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type Row = {
  id?: string;
  actor?: string;
  action?: string;
  target?: string;
  ip?: string;
  userAgent?: string;
  device?: string;
  createdAt?: string;
};

export default function AdminAuditPage() {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/admin/audit", { credentials: "include" });
      const j = await r.json();
      if (j.success) setRows(j.data || []);
    })();
  }, []);

  return (
    <AdminShell title="Audit perangkat" subtitle="Perangkat yang masuk admin — tidak bisa dihapus">
      <div className="ac-card">
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--ac-muted)" }}>
          Log append-only. Tidak ada tombol hapus. Setiap login admin tercatat.
        </p>
        {rows.length === 0 ? (
          <div className="ac-empty">Belum ada log</div>
        ) : (
          <table className="ac-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Actor</th>
                <th>Aksi</th>
                <th>Perangkat</th>
                <th>IP</th>
                <th>User-Agent</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={String(r.id || i)}>
                  <td style={{ fontSize: 12, color: "var(--ac-muted)" }}>
                    {String(r.createdAt || "")}
                  </td>
                  <td>{String(r.actor || "")}</td>
                  <td>{String(r.action || "")}</td>
                  <td>{String(r.device || "—")}</td>
                  <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                    {String(r.ip || "—")}
                  </td>
                  <td style={{ fontSize: 11, maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {String(r.userAgent || "—")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
