import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow build without live DB; prisma generate uses env at install time
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
};

export default nextConfig;
