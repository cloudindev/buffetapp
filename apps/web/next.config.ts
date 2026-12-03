import type { NextConfig } from "next";
import path from "node:path";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const s3Public = process.env.S3_PUBLIC_URL ? new URL(process.env.S3_PUBLIC_URL) : null;

const nextConfig: NextConfig = {
  // See docs/DECISIONS.md #2
  cacheComponents: false,
  // E2E builds into their own folder so they never clash with `next dev` (see playwright.config.ts).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  // Monorepo: trace dependencies from the workspace root so the standalone build is self-contained.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "@node-rs/argon2", "ioredis", "@react-pdf/renderer", "pg"],
  images: {
    remotePatterns: [
      ...(s3Public
        ? [{ protocol: s3Public.protocol.replace(":", "") as "http" | "https", hostname: s3Public.hostname }]
        : []),
      { protocol: "http", hostname: "localhost" },
    ],
  },
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
