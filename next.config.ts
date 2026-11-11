import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [];
  },
  async redirects() {
    return [
      { source: "/admin", destination: "/admin.html", permanent: false },
      { source: "/admin/login", destination: "/admin.html", permanent: false },
      { source: "/admin/:path*", destination: "/admin.html", permanent: false },
    ];
  },
};

export default nextConfig;
