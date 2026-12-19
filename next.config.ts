import type { NextConfig } from "next";

// Secret admin base path (not /admin)
const SECRET = "/nkr-x7f3k9m2";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https: wss:",
      "frame-src 'self' https://challenges.cloudflare.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    return [
      // Secret path → Next.js admin app (server-side), NOT static HTML
      { source: SECRET, destination: "/admin" },
      { source: `${SECRET}/login`, destination: "/admin/login" },
      { source: `${SECRET}/:path*`, destination: "/admin/:path*" },
    ];
  },
  async redirects() {
    return [
      // Public /admin blocked
      { source: "/admin", destination: "/", permanent: false },
      { source: "/admin/:path*", destination: "/", permanent: false },
      // Old static console paths → secret Next login
      { source: "/nkr-k9m2x7q1p4a8f3.html", destination: `${SECRET}/login`, permanent: false },
      { source: "/x7f3k9m2-console.html", destination: `${SECRET}/login`, permanent: false },
      { source: "/admin.html", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
