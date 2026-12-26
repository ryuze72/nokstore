import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pesanan & Checkout — NokosReceh",
  description: "Halaman checkout NokosReceh: pilih layanan, top up QRIS, dan terima kode OTP.",
  robots: { index: false, follow: true },
  alternates: { canonical: "https://nokosreceh.my.id/pesanan" },
};

const steps = [
  "Pilih aplikasi dan negara di tab Beli Nomor",
  "Top up saldo via QRIS (mulai Rp 1.000)",
  "Konfirmasi pesanan, nomor virtual langsung aktif",
  "Kode OTP muncul otomatis, refund 100% jika tidak masuk",
];

export default function PesananPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f2f6fc",
        color: "#0a1224",
        fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <section
        style={{
          maxWidth: 440,
          width: "100%",
          background: "#fff",
          borderRadius: 24,
          padding: 28,
          boxShadow: "0 10px 40px rgba(10,18,36,.08)",
        }}
      >
        <h1 style={{ fontSize: 26, margin: "0 0 8px" }}>Checkout Pesanan</h1>
        <p style={{ color: "#5b6677", fontSize: 14, lineHeight: 1.6 }}>
          Mulai pesanan nokos kamu di NokosReceh. Prosesnya otomatis 24 jam.
        </p>
        <ol style={{ paddingLeft: 20, lineHeight: 1.9, fontSize: 14 }}>
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <Link
          href="/"
          style={{
            display: "block",
            textAlign: "center",
            marginTop: 20,
            padding: "14px 18px",
            borderRadius: 14,
            background: "#2f6bff",
            color: "#fff",
            fontWeight: 700,
            textDecoration: "none",
          }}
        >
          Lanjut ke Checkout
        </Link>
      </section>
    </main>
  );
}
