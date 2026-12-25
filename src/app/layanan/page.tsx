import type { Metadata } from "next";
import Link from "next/link";
import { SEO_SERVICES, SITE_URL } from "@/lib/seo-services";

export const metadata: Metadata = {
  title: "Daftar Layanan Nokos Murah — WhatsApp, Telegram, Gmail, OpenAI | NokosReceh",
  description:
    "Lihat daftar layanan nokos & nomor virtual OTP populer di NokosReceh: WhatsApp, Telegram, Google/Gmail, OpenAI/ChatGPT, TikTok, Instagram, Discord, Shopee. QRIS 24/7 & auto-refund 100%.",
  keywords: [
    "layanan nokos",
    "beli nokos murah",
    "nokos whatsapp",
    "nokos telegram",
    "nokos gmail",
    "nokos openai",
    "nokosreceh",
  ],
  alternates: { canonical: `${SITE_URL}/layanan` },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: `${SITE_URL}/layanan`,
    siteName: "NokosReceh",
    title: "Daftar Layanan Nokos Murah — NokosReceh",
    description:
      "Beli nokos & nomor virtual OTP instan untuk WhatsApp, Telegram, Google, OpenAI, TikTok, Instagram, Discord, dan 400+ layanan lainnya.",
    images: [{ url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 }],
  },
};

export default function LayananHubPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Beranda", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Layanan Nokos", item: `${SITE_URL}/layanan` },
        ],
      },
      {
        "@type": "ItemList",
        name: "Daftar Layanan Nokos Populer di NokosReceh",
        itemListElement: SEO_SERVICES.map((s, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: `Nokos ${s.serviceName}`,
          url: `${SITE_URL}/layanan/${s.slug}`,
        })),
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
            maxWidth: 980,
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
            <Link href="/panduan" style={{ color: "#586782", textDecoration: "none", fontWeight: 600 }}>
              Panduan
            </Link>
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

      <div style={{ maxWidth: 980, margin: "0 auto", padding: "36px 20px 64px" }}>
        <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: "#586782", marginBottom: 14 }}>
          <a href="/" style={{ color: "#007aff", textDecoration: "none" }}>
            Beranda
          </a>{" "}
          / <span>Layanan Nokos</span>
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
          Layanan <span style={{ color: "#007aff" }}>Nokos</span> &amp; Nomor Virtual OTP Populer
        </h1>
        <p style={{ fontSize: 16, lineHeight: 1.65, color: "#586782", maxWidth: "66ch", margin: "0 0 30px" }}>
          Pilih aplikasi yang ingin Anda verifikasi. NokosReceh menyediakan nomor virtual instan dari
          180+ negara dengan pembayaran QRIS otomatis 24/7 dan garansi auto-refund 100%.
        </p>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 16,
          }}
        >
          {SEO_SERVICES.map((s) => (
            <article
              key={s.slug}
              style={{
                background: "#ffffff",
                border: "1px solid rgba(15,23,42,0.08)",
                borderRadius: 20,
                padding: 20,
                boxShadow: "0 10px 26px -16px rgba(15,35,80,0.14)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#108542", marginBottom: 6 }}>
                  Mulai Rp{s.startingPriceRp.toLocaleString("id-ID")}
                </div>
                <h2 style={{ fontSize: 18, lineHeight: 1.35, margin: "0 0 8px", fontWeight: 800 }}>
                  <Link
                    href={`/layanan/${s.slug}`}
                    style={{ color: "#0a1224", textDecoration: "none" }}
                  >
                    Nokos {s.serviceName}
                  </Link>
                </h2>
                <p style={{ fontSize: 13.5, lineHeight: 1.6, color: "#586782", margin: 0 }}>
                  {s.description}
                </p>
              </div>
              <Link
                href={`/layanan/${s.slug}`}
                style={{ color: "#007aff", fontWeight: 700, fontSize: 14, textDecoration: "none" }}
              >
                Lihat detail &amp; cara beli →
              </Link>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
