import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure all bundled knowledge indexes, video guides, and updates are traced into Vercel serverless routes
  outputFileTracingIncludes: {
    "/api/**": [
      "./data/manual-index.json",
      "./data/telegram-index.json",
      "./data/sg-official-kb.json",
      "./data/video-guides.json",
      "./data/latest-updates.json",
      "./data/sg-ev-chargers.json",
      "./data/sg-carparks.json",
      "./data/seed-faq.json",
    ],
  },
};

export default nextConfig;
