import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getGuideBySlug, SEO_GUIDES, SITE_URL } from "@/lib/seo-guides";

type Props = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return SEO_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) return { title: "Panduan Tidak Ditemukan | NokosReceh" };

  const url = `${SITE_URL}/panduan/${guide.slug}`;
  return {
    title: guide.metaTitle,
    description: guide.description,
    keywords: guide.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: "id_ID",
      url,
      siteName: "NokosReceh",
      title: guide.metaTitle,
      description: guide.description,
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
      images: [{ url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 }],
    },
    twitter: {
      card: "summary_large_image",
      title: guide.metaTitle,
      description: guide.description,
      images: [`${SITE_URL}/icon-512.png`],
    },
  };
}

export default async function GuideDetailPage({ params }: Props) {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) notFound();

  const url = `${SITE_URL}/panduan/${guide.slug}`;
  const others = SEO_GUIDES.filter((g) => g.slug !== guide.slug);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Beranda", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Panduan Nokos", item: `${SITE_URL}/panduan` },
          { "@type": "ListItem", position: 3, name: guide.title, item: url },
        ],
      },
      {
        "@type": "Article",
        headline: guide.title,
        description: guide.description,
        inLanguage: "id-ID",
        datePublished: guide.publishedAt,
        dateModified: guide.updatedAt,
        mainEntityOfPage: url,
        author: { "@type": "Organization", name: "NokosReceh", url: `${SITE_URL}/` },
        publisher: {
          "@type": "Organization",
          name: "NokosReceh",
          logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` },
        },
        image: `${SITE_URL}/icon-512.png`,
      },
      ...(guide.faqs.length
        ? [
            {
              "@type": "FAQPage",
              mainEntity: guide.faqs.map((f) => ({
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
            maxWidth: 860,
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
            <Link
              href="/panduan"
              style={{ color: "#586782", textDecoration: "none", fontWeight: 600 }}
            >
              Semua Panduan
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

      <article style={{ maxWidth: 860, margin: "0 auto", padding: "32px 20px 64px" }}>
        <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: "#586782", marginBottom: 14 }}>
          <a href="/" style={{ color: "#007aff", textDecoration: "none" }}>
            Beranda
          </a>{" "}
          /{" "}
          <Link href="/panduan" style={{ color: "#007aff", textDecoration: "none" }}>
            Panduan
          </Link>{" "}
          / <span>{guide.category}</span>
        </nav>

        <div
          style={{
            background: "#ffffff",
            border: "1px solid rgba(15,23,42,0.08)",
            borderRadius: 24,
            padding: "clamp(22px, 4vw, 38px)",
            boxShadow: "0 12px 30px -18px rgba(15,35,80,0.14)",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: "#007aff", marginBottom: 10 }}>
            {guide.category} · {guide.readMinutes} menit baca · Diperbarui {guide.updatedAt}
          </div>

          <h1
            style={{
              fontSize: "clamp(26px, 4.5vw, 36px)",
              lineHeight: 1.2,
              fontWeight: 800,
              margin: "0 0 14px",
              letterSpacing: "-0.025em",
            }}
          >
            {guide.title}
          </h1>

          <p style={{ fontSize: 16, lineHeight: 1.7, color: "#475569", margin: "0 0 28px" }}>
            {guide.description}
          </p>

          {guide.sections.map((sec) => (
            <section key={sec.heading} style={{ marginBottom: 26 }}>
              <h2
                style={{
                  fontSize: 21,
                  lineHeight: 1.3,
                  fontWeight: 800,
                  margin: "0 0 10px",
                  color: "#0a1224",
                }}
              >
                {sec.heading}
              </h2>
              {sec.paragraphs.map((p, i) => (
                <p
                  key={i}
                  style={{ fontSize: 15.5, lineHeight: 1.75, color: "#334155", margin: "0 0 12px" }}
                >
                  {p}
                </p>
              ))}
              {sec.bullets && (
                <ul
                  style={{
                    margin: "8px 0 0",
                    paddingLeft: 20,
                    color: "#334155",
                    fontSize: 15,
                    lineHeight: 1.75,
                  }}
                >
                  {sec.bullets.map((b, i) => (
                    <li key={i} style={{ marginBottom: 6 }}>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {guide.faqs.length > 0 && (
            <section
              style={{
                marginTop: 32,
                paddingTop: 24,
                borderTop: "1px solid rgba(15,23,42,0.08)",
              }}
            >
              <h2 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 14px" }}>
                Pertanyaan Umum (FAQ)
              </h2>
              <div style={{ display: "grid", gap: 12 }}>
                {guide.faqs.map((f, i) => (
                  <div
                    key={i}
                    style={{
                      background: "#f7f9fe",
                      border: "1px solid rgba(15,23,42,0.07)",
                      borderRadius: 14,
                      padding: "14px 16px",
                    }}
                  >
                    <h3 style={{ margin: "0 0 6px", fontSize: 15.5, fontWeight: 700 }}>{f.q}</h3>
                    <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.65, color: "#475569" }}>
                      {f.a}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div
            style={{
              marginTop: 32,
              background: "linear-gradient(140deg, #06132b 0%, #0b2556 55%, #0e3d8a 100%)",
              color: "#ffffff",
              borderRadius: 18,
              padding: "22px 20px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 14,
            }}
          >
            <div>
              <strong style={{ fontSize: 17, display: "block", marginBottom: 4 }}>
                Butuh Nokos OTP Instan Sekarang?
              </strong>
              <span style={{ fontSize: 13.5, color: "rgba(255,255,255,0.82)" }}>
                Top up QRIS otomatis 24/7 mulai Rp1.000 · Auto-refund 100% jika OTP tidak masuk.
              </span>
            </div>
            <a
              href="/"
              style={{
                background: "#ffffff",
                color: "#0b2556",
                padding: "10px 18px",
                borderRadius: 999,
                fontWeight: 800,
                fontSize: 14,
                textDecoration: "none",
              }}
            >
              Beli Nokos di NokosReceh →
            </a>
          </div>
        </div>

        <section style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: 18, fontWeight: 800, margin: "0 0 14px" }}>Panduan Lainnya</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 14,
            }}
          >
            {others.map((o) => (
              <Link
                key={o.slug}
                href={`/panduan/${o.slug}`}
                style={{
                  background: "#ffffff",
                  border: "1px solid rgba(15,23,42,0.08)",
                  borderRadius: 16,
                  padding: 16,
                  textDecoration: "none",
                  color: "#0a1224",
                  display: "block",
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: "#007aff", marginBottom: 6 }}>
                  {o.category}
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.4 }}>{o.title}</div>
              </Link>
            ))}
          </div>
        </section>
      </article>
    </main>
  );
}
