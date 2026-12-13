import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure the bundled manual index and seed FAQ JSON are included in Vercel serverless traces
  outputFileTracingIncludes: {
    "/api/**": ["./data/manual-index.json", "./data/seed-faq.json"],
  },
};

export default nextConfig;
