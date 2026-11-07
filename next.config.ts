import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin", "bcryptjs"],
  async redirects() {
    return [
      { source: "/store.html", destination: "/", permanent: true },
      // JANGAN redirect /index.html → /  (bikin loop dengan page.tsx)
      { source: "/setor", destination: "/", permanent: true },
      { source: "/setor.html", destination: "/", permanent: true },
      { source: "/redis-live.html", destination: "/", permanent: true },
    ];
  },
};

export default nextConfig;
