"use client";

import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminPricingPage() {
  return (
    <AdminShell title="Harga & layanan" subtitle="Markup global diatur di Pengaturan">
      <div className="ac-card">
        <h2>Markup</h2>
        <p style={{ fontSize: 13, color: "var(--ac-muted)", lineHeight: 1.6 }}>
          Saat ini markup toko memakai <strong>markupPct</strong> global dari Settings
          (lihat menu Pengaturan). Per-layanan / per-negara bisa ditambah setelah DATABASE_URL aktif
          (tabel StoreSetting JSON).
        </p>
        <ul style={{ marginTop: 12, color: "var(--ac-muted)", fontSize: 13, lineHeight: 1.8 }}>
          <li>Server Plus (s2) / Express (s1) — toggle di storefront user</li>
          <li>Harga etalase = modal Nokos + markup toko</li>
          <li>Deposit ByFast: markup fee terpisah (additional_amount)</li>
        </ul>
      </div>
    </AdminShell>
  );
}
