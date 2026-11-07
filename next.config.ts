import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin", "bcryptjs"],
  async redirects() {
    return [
      { source: "/store.html", destination: "/", permanent: true },
      { source: "/setor", destination: "/", permanent: true },
      { source: "/setor.html", destination: "/", permanent: true },
      { source: "/redis-live.html", destination: "/", permanent: true },
    ];
  },
  async rewrites() {
    return [
      // Sajikan public/index.html di root (sementara)
      { source: "/", destination: "/index.html" },
    ];
  },
};

export default nextConfig;
