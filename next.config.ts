import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // demo 构建写到独立目录，避免覆盖生产 .next
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
};

export default nextConfig;
