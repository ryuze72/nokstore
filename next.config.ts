import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["firebase-admin", "bcryptjs"],
  async rewrites() {
    return [
      // Satu domain: / = toko (tanpa /store.html di URL)
      { source: "/", destination: "/store.html" },
    ];
  },
};

export default nextConfig;
