import type { NextConfig } from "next";

const SECRET = "/nkr-x7f3k9m2";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  async rewrites() {
    return [
      { source: SECRET, destination: "/admin" },
      { source: `${SECRET}/:path*`, destination: "/admin/:path*" },
    ];
  },
  async redirects() {
    return [
      { source: "/admin", destination: "/", permanent: false },
      { source: "/admin/:path*", destination: "/", permanent: false },
      { source: "/admin.html", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
