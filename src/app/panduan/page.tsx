import type { Metadata } from "next";
import Link from "next/link";
import { SEO_GUIDES, SITE_URL } from "@/lib/seo-guides";

export const metadata: Metadata = {
  title: "Panduan & Artikel Nokos — Cara Beli Nomor Virtual OTP Murah | NokosReceh",
  description:
    "Kumpulan panduan lengkap tentang nokos: apa itu nokos, cara beli nokos WhatsApp & Telegram murah via QRIS 24 jam, dan tips menjaga akun nokos tetap aman.",
  keywords: [
    "panduan nokos",
    "apa itu nokos",
    "cara beli nokos",
    "nokos whatsapp murah",
    "nomor virtual otp",
    "nokosreceh",
  ],
  alternates: {
    canonical: `${SITE_URL}/panduan`,
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: `${SITE_URL}/panduan`,
    siteName: "NokosReceh",
    title: "Panduan & Artikel Nokos — NokosReceh",
    description:
      "Pelajari cara beli nokos murah, fungsi nomor virtual OTP, dan tips keamanan akun di NokosReceh.",
    images: [{ url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 }],
  },
};

export default function PanduanHubPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Beranda", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Panduan Nokos", item: `${SITE_URL}/panduan` },
        ],
      },
      {
        "@type": "CollectionPage",
        name: "Panduan & Artikel Nokos — NokosReceh",
        url: `${SITE_URL}/panduan`,
        inLanguage: "id-ID",
        description:
          "Kumpulan panduan edukasi seputar nokos (nomor virtual OTP), cara pembelian via QRIS, dan tips keamanan akun.",
      },
    ],
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f2f6fc",
        color: "#0a1224",
        fontFamily:
          '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header
        style={{
          background: "#ffffff",
          borderBottom: "1px solid rgba(15,23,42,0.08)",
          position: "sticky",
          top: 0,
          zIndex: 20,
        }}
      >
        <div
          style={{
            maxWidth: 960,
            margin: "0 auto",
            padding: "14px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <a
            href="/"
            style={{
              fontWeight: 800,
              fontSize: 18,
              color: "#0a1224",
              textDecoration: "none",
              letterSpacing: "-0.02em",
            }}
          >
            Nokos<span style={{ color: "#007aff" }}>Receh</span>
          </a>
          <nav style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 14 }}>
            <a href="/" style={{ color: "#586782", textDecoration: "none", fontWeight: 600 }}>
              Beranda
            </a>
            <a
              href="/"
              style={{
                background: "#007aff",
                color: "#ffffff",
                padding: "8px 14px",
                borderRadius: 999,
                textDecoration: "none",
                fontWeight: 700,
              }}
            >
              Beli Nokos
            </a>
          </nav>
        </div>
      </header>

      <div style={{ maxWidth: 960, margin: "0 auto", padding: "36px 20px 64px" }}>
        <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: "#586782", marginBottom: 14 }}>
          <a href="/" style={{ color: "#007aff", textDecoration: "none" }}>
            Beranda
          </a>{" "}
          / <span>Panduan Nokos</span>
        </nav>

        <h1
          style={{
            fontSize: "clamp(28px, 5vw, 40px)",
            lineHeight: 1.15,
            fontWeight: 800,
            margin: "0 0 12px",
            letterSpacing: "-0.03em",
          }}
        >
          Panduan Lengkap <span style={{ color: "#007aff" }}>Nokos</span> &amp; Nomor Virtual OTP
        </h1>
        <p style={{ fontSize: 16, lineHeight: 1.65, color: "#586782", maxWidth: "65ch", margin: "0 0 32px" }}>
          Pelajari pengertian nokos, cara beli nomor virtual OTP murah lewat QRIS otomatis 24 jam,
          hingga tips menjaga akun WhatsApp dan Telegram Anda tetap aman.
        </p>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 18,
          }}
        >
          {SEO_GUIDES.map((g) => (
            <article
              key={g.slug}
              style={{
                background: "#ffffff",
                border: "1px solid rgba(15,23,42,0.08)",
                borderRadius: 20,
                padding: 22,
                boxShadow: "0 10px 26px -16px rgba(15,35,80,0.14)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 14,
              }}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 12,
                    fontWeight: 700,
                    color: "#007aff",
                    marginBottom: 8,
                  }}
                >
                  <span>{g.category}</span>
                  <span style={{ color: "#586782", fontWeight: 600 }}>{g.readMinutes} menit baca</span>
                </div>
                <h2 style={{ fontSize: 19, lineHeight: 1.35, margin: "0 0 10px", fontWeight: 800 }}>
                  <Link
                    href={`/panduan/${g.slug}`}
                    style={{ color: "#0a1224", textDecoration: "none" }}
                  >
                    {g.title}
                  </Link>
                </h2>
                <p style={{ fontSize: 14, lineHeight: 1.6, color: "#586782", margin: 0 }}>
                  {g.excerpt}
                </p>
              </div>
              <Link
                href={`/panduan/${g.slug}`}
                style={{
                  color: "#007aff",
                  fontWeight: 700,
                  fontSize: 14,
                  textDecoration: "none",
                }}
              >
                Baca panduan lengkap →
              </Link>
            </article>
          ))}
        </section>

        <section
          style={{
            marginTop: 40,
            background: "linear-gradient(140deg, #06132b 0%, #0b2556 55%, #0e3d8a 100%)",
            color: "#ffffff",
            borderRadius: 24,
            padding: "28px 24px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div>
            <h2 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800 }}>
              Siap Beli Nokos Murah &amp; Instan?
            </h2>
            <p style={{ margin: 0, fontSize: 14, color: "rgba(255,255,255,0.82)", maxWidth: "54ch" }}>
              Top up QRIS otomatis 24/7 mulai Rp1.000, dukung 400+ layanan di 180+ negara, dengan
              garansi auto-refund 100% jika OTP tidak masuk.
            </p>
          </div>
          <a
            href="/"
            style={{
              background: "#ffffff",
              color: "#0b2556",
              padding: "12px 20px",
              borderRadius: 999,
              fontWeight: 800,
              fontSize: 14,
              textDecoration: "none",
            }}
          >
            Buka NokosReceh →
          </a>
        </section>
      </div>
    </main>
  );
}
