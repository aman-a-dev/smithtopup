import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  images: {
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "shop2topup.com",
        pathname: "/api/public/img/**",
      },
    ],
  },
};

export default nextConfig;
