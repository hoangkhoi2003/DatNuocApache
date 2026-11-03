import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vinext inspects multipart POST bodies before dispatching upload routes.
  // Allow an 8 MB image plus multipart overhead; /api/uploads validates files.
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
};

export default nextConfig;
