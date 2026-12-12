"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

type Dash = {
  stats: {
    ordersToday: number;
    orders7: number;
    revenueToday: number;
    revenue7: number;
    profitToday: number;
    depositsToday: number;
    depositsPaidToday: number;
    usersToday: number;
    users7: number;
    usersTotal: number;
    topServices: { service: string; count: number }[];
    chart: { date: string; orders: number; revenue: number }[];
  };
  nokosBalance: number | null;
  byfastPaidSum: number | null;
  lowNokos: boolean;
  db: boolean;
  store?: string;
  usersTotal: number;
};

function rp(n: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export default function AdminDashboard() {
  const [data, setData] = useState<Dash | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 12000);

    (async () => {
      try {
        const r = await fetch("/api/admin/dashboard", { signal: ac.signal });
        const j = await r.json();
        if (cancelled) return;
        if (!j.success) setErr(j.error || "Gagal muat");
        else setData(j.data);
      } catch (e) {
        if (cancelled) return;
        setErr(e instanceof Error ? e.message : "Gagal muat dashboard");
        setData({
          stats: {
            ordersToday: 0,
            orders7: 0,
            revenueToday: 0,
            revenue7: 0,
            profitToday: 0,
            depositsToday: 0,
            depositsPaidToday: 0,
            usersToday: 0,
            users7: 0,
            usersTotal: 0,
            topServices: [],
            chart: [],
          },
          nokosBalance: null,
          byfastPaidSum: null,
          lowNokos: false,
          db: false,
          usersTotal: 0,
        });
      } finally {
        clearTimeout(t);
      }
    })();

    return () => {
      cancelled = true;
      ac.abort();
      clearTimeout(t);
    };
  }, []);

  return (
    <AdminShell title="Dashboard" subtitle="Ringkasan toko hari ini — angka penting di satu layar">
      {err && <div className="ac-error">{err}</div>}

      <div className="ac-row" style={{ marginBottom: 16 }}>
        <Link className="ac-btn ac-btn-primary ac-btn-sm" href="/nkr-x7f3k9m2/notifications">
          Kirim notifikasi
        </Link>
        <Link className="ac-btn ac-btn-sm" href="/nkr-x7f3k9m2/users">
          Kelola user
        </Link>
        <Link className="ac-btn ac-btn-sm" href="/nkr-x7f3k9m2/deposits">
          Deposit
        </Link>
        <Link className="ac-btn ac-btn-sm" href="/nkr-x7f3k9m2/settings">
          Pengaturan
        </Link>
      </div>

      {!data ? (
        <div className="ac-empty">Memuat…</div>
      ) : (
        <>
          {!data.db && (
            <div className="ac-card" style={{ borderColor: "rgba(251,191,36,.4)" }}>
              <strong>Penyimpanan: {data.store || "memory"}</strong>
              <p style={{ color: "var(--ac-muted)", fontSize: 13, marginTop: 6 }}>
                User permanen lewat Redis (Upstash). Order/deposit permanen butuh database yang valid.
                Pastikan env Redis terpasang di Vercel.
              </p>
            </div>
          )}

          {data.lowNokos && (
            <div className="ac-card" style={{ borderColor: "rgba(224,37,74,.35)", marginBottom: 12 }}>
              <strong style={{ color: "var(--ac-bad)" }}>Saldo Nokos menipis</strong>
              <p style={{ color: "var(--ac-muted)", fontSize: 13, marginTop: 6 }}>
                Isi saldo provider Nokos agar order nomor tidak gagal.
              </p>
            </div>
          )}

          <h2 style={{ fontSize: 15, margin: "8px 0 12px", color: "var(--ac-muted)" }}>
            Hari ini
          </h2>
          <div className="ac-grid">
            <div className="ac-stat">
              <div className="lbl">Order</div>
              <div className="val">{data.stats.ordersToday}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Omzet</div>
              <div className="val">{rp(data.stats.revenueToday)}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Profit</div>
              <div className="val">{rp(data.stats.profitToday)}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Deposit lunas</div>
              <div className="val">{data.stats.depositsPaidToday}</div>
            </div>
          </div>

          <h2 style={{ fontSize: 15, margin: "8px 0 12px", color: "var(--ac-muted)" }}>
            Saldo & user
          </h2>
          <div className="ac-grid">
            <div className={`ac-stat ${data.lowNokos ? "warn" : ""}`}>
              <div className="lbl">Saldo Nokos (provider)</div>
              <div className="val">
                {data.nokosBalance == null ? "—" : rp(data.nokosBalance)}
              </div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Total user terdaftar</div>
              <div className="val">{data.usersTotal}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">User baru (7 hari)</div>
              <div className="val">{data.stats.users7}</div>
            </div>
            <div className="ac-stat">
              <div className="lbl">Gateway paid (akumulasi)</div>
              <div className="val">
                {data.byfastPaidSum == null ? "—" : rp(data.byfastPaidSum)}
              </div>
            </div>
          </div>

          <div className="ac-card">
            <h2>Order 7 hari terakhir</h2>
            {data.stats.chart.length === 0 ? (
              <div className="ac-empty">Belum ada data chart — order akan muncul di sini</div>
            ) : (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end", height: 120 }}>
                {data.stats.chart.map((c) => {
                  const max = Math.max(1, ...data.stats.chart.map((x) => x.orders));
                  const h = Math.max(4, (c.orders / max) * 100);
                  return (
                    <div key={c.date} style={{ flex: 1, textAlign: "center" }}>
                      <div
                        style={{
                          height: h,
                          background: "linear-gradient(180deg, var(--ac-brand), var(--ac-brand2))",
                          borderRadius: 6,
                          marginBottom: 6,
                        }}
                        title={`${c.orders} order · ${rp(c.revenue)}`}
                      />
                      <div style={{ fontSize: 10, color: "var(--ac-muted)" }}>{c.date.slice(5)}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="ac-card">
            <h2>Layanan terlaris</h2>
            {data.stats.topServices.length === 0 ? (
              <div className="ac-empty">Belum ada order</div>
            ) : (
              <table className="ac-table">
                <thead>
                  <tr>
                    <th>Layanan</th>
                    <th>Jumlah order</th>
                  </tr>
                </thead>
                <tbody>
                  {data.stats.topServices.map((s) => (
                    <tr key={s.service}>
                      <td>{s.service}</td>
                      <td>{s.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </AdminShell>
  );
}
