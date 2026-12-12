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
      { source: SECRET, destination: "/x7f3k9m2-console.html" },
      { source: `${SECRET}/:path*`, destination: "/x7f3k9m2-console.html" },
    ];
  },
  async redirects() {
    return [
      { source: "/admin", destination: "/", permanent: false },
      { source: "/admin/:path*", destination: "/", permanent: false },
      
    ];
  },
};

export default nextConfig;
