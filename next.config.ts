import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin", "bcryptjs"],
  async redirects() {
    return [
      { source: "/store.html", destination: "/index.html", permanent: true },
      { source: "/setor", destination: "/", permanent: true },
      { source: "/setor.html", destination: "/", permanent: true },
      { source: "/redis-live.html", destination: "/", permanent: true },
      { source: "/admin", destination: "/", permanent: false },
      { source: "/admin/:path*", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
