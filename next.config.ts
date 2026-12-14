import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure bundled knowledge indexes and seed FAQ JSON are included in Vercel serverless traces
  outputFileTracingIncludes: {
    "/api/**": [
      "./data/manual-index.json",
      "./data/telegram-index.json",
      "./data/seed-faq.json",
    ],
  },
};

export default nextConfig;
