"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminAuditPage() {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/admin/audit");
      const j = await r.json();
      if (j.success) setRows(j.data || []);
    })();
  }, []);

  return (
    <AdminShell title="Audit log" subtitle="Jejak aksi admin">
      <div className="ac-card">
        {rows.length === 0 ? (
          <div className="ac-empty">Belum ada log</div>
        ) : (
          <table className="ac-table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Actor</th>
                <th>Aksi</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={String(r.id || i)}>
                  <td style={{ fontSize: 12, color: "var(--ac-muted)" }}>
                    {String(r.createdAt || "")}
                  </td>
                  <td>{String(r.actor)}</td>
                  <td>{String(r.action)}</td>
                  <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                    {String(r.target || "—")}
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
