import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getServiceBySlug, SEO_SERVICES, SITE_URL } from "@/lib/seo-services";

type Props = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return SEO_SERVICES.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const svc = getServiceBySlug(slug);
  if (!svc) return { title: "Layanan Tidak Ditemukan | NokosReceh" };

  const url = `${SITE_URL}/layanan/${svc.slug}`;
  return {
    title: svc.metaTitle,
    description: svc.description,
    keywords: svc.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "id_ID",
      url,
      siteName: "NokosReceh",
      title: svc.metaTitle,
      description: svc.description,
      images: [{ url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 }],
    },
    twitter: {
      card: "summary_large_image",
      title: svc.metaTitle,
      description: svc.description,
      images: [`${SITE_URL}/icon-512.png`],
    },
  };
}

export default async function ServiceDetailPage({ params }: Props) {
  const { slug } = await params;
  const svc = getServiceBySlug(slug);
  if (!svc) notFound();

  const url = `${SITE_URL}/layanan/${svc.slug}`;
  const others = SEO_SERVICES.filter((s) => s.slug !== svc.slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Beranda", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Layanan Nokos", item: `${SITE_URL}/layanan` },
          { "@type": "ListItem", position: 3, name: `Nokos ${svc.serviceName}`, item: url },
        ],
      },
      {
        "@type": "Service",
        name: `Nokos ${svc.serviceName} — NokosReceh`,
        description: svc.description,
        serviceType: "Nomor Virtual SMS OTP",
        provider: {
          "@type": "Organization",
          name: "NokosReceh",
          url: `${SITE_URL}/`,
        },
        areaServed: "ID",
        offers: {
          "@type": "Offer",
          priceCurrency: "IDR",
          price: String(svc.startingPriceRp),
          availability: "https://schema.org/InStock",
          url: `${SITE_URL}/`,
        },
      },
      ...(svc.faqs.length
        ? [
            {
              "@type": "FAQPage",
              mainEntity: svc.faqs.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            },
          ]
        : []),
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
            maxWidth: 880,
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
            <Link href="/layanan" style={{ color: "#586782", textDecoration: "none", fontWeight: 600 }}>
              Semua Layanan
            </Link>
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
              Beli Sekarang
            </a>
          </nav>
        </div>
      </header>

      <div style={{ maxWidth: 880, margin: "0 auto", padding: "32px 20px 64px" }}>
        <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: "#586782", marginBottom: 14 }}>
          <a href="/" style={{ color: "#007aff", textDecoration: "none" }}>
            Beranda
          </a>{" "}
          /{" "}
          <Link href="/layanan" style={{ color: "#007aff", textDecoration: "none" }}>
            Layanan
          </Link>{" "}
          / <span>Nokos {svc.serviceName}</span>
        </nav>

        <section
          style={{
            background: "#ffffff",
            border: "1px solid rgba(15,23,42,0.08)",
            borderRadius: 24,
            padding: "clamp(22px, 4vw, 38px)",
            boxShadow: "0 12px 30px -18px rgba(15,35,80,0.14)",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: "#108542", marginBottom: 10 }}>
            ● Stok Aktif · Mulai Rp{svc.startingPriceRp.toLocaleString("id-ID")} · QRIS 24/7
          </div>

          <h1
            style={{
              fontSize: "clamp(26px, 4.5vw, 36px)",
              lineHeight: 1.2,
              fontWeight: 800,
              margin: "0 0 12px",
              letterSpacing: "-0.025em",
            }}
          >
            {svc.headline}
          </h1>

          <p style={{ fontSize: 16, lineHeight: 1.7, color: "#475569", margin: "0 0 22px" }}>
            {svc.description}
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 28 }}>
            <a
              href="/"
              style={{
                background: "#007aff",
                color: "#ffffff",
                padding: "12px 22px",
                borderRadius: 999,
                fontWeight: 800,
                fontSize: 14.5,
                textDecoration: "none",
              }}
            >
              Beli Nokos {svc.shortName} Sekarang →
            </a>
            <Link
              href="/panduan/cara-beli-nokos-whatsapp-murah"
              style={{
                background: "#ecf2fb",
                color: "#0b2556",
                padding: "12px 18px",
                borderRadius: 999,
                fontWeight: 700,
                fontSize: 14,
                textDecoration: "none",
              }}
            >
              Baca Cara Beli
            </Link>
          </div>

          <h2 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 10px" }}>
            Keunggulan Nokos {svc.serviceName} di NokosReceh
          </h2>
          <ul style={{ margin: "0 0 24px", paddingLeft: 20, color: "#334155", fontSize: 15, lineHeight: 1.75 }}>
            {svc.benefits.map((b, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                {b}
              </li>
            ))}
          </ul>

          <h2 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 10px" }}>
            Pilihan Negara Populer
          </h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 26 }}>
            {svc.countriesSample.map((c) => (
              <span
                key={c}
                style={{
                  background: "#f2f6fc",
                  border: "1px solid rgba(15,23,42,0.08)",
                  borderRadius: 999,
                  padding: "6px 12px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#334155",
                }}
              >
                {c}
              </span>
            ))}
          </div>

          <h2 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 10px" }}>
            Cara Beli Nokos {svc.serviceName}
          </h2>
          <ol style={{ margin: "0 0 26px", paddingLeft: 20, color: "#334155", fontSize: 15, lineHeight: 1.75 }}>
            {svc.steps.map((st, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                {st}
              </li>
            ))}
          </ol>

          {svc.faqs.length > 0 && (
            <section style={{ paddingTop: 20, borderTop: "1px solid rgba(15,23,42,0.08)" }}>
              <h2 style={{ fontSize: 19, fontWeight: 800, margin: "0 0 12px" }}>
                FAQ Nokos {svc.serviceName}
              </h2>
              <div style={{ display: "grid", gap: 10 }}>
                {svc.faqs.map((f, i) => (
                  <div
                    key={i}
                    style={{
                      background: "#f7f9fe",
                      border: "1px solid rgba(15,23,42,0.07)",
                      borderRadius: 14,
                      padding: "14px 16px",
                    }}
                  >
                    <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 700 }}>{f.q}</h3>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: "#475569" }}>
                      {f.a}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </section>

        <section style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, margin: "0 0 12px" }}>Layanan Nokos Lainnya</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {others.map((o) => (
              <Link
                key={o.slug}
                href={`/layanan/${o.slug}`}
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(15,23,42,0.08)",
                  borderRadius: 999,
                  padding: "8px 14px",
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: "#0a1224",
                  textDecoration: "none",
                }}
              >
                Nokos {o.serviceName}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
