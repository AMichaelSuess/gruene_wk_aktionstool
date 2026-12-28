import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { LOCALES } from "./src/i18n/locales";

const isDev = process.env.NODE_ENV === "development";

// The Content Security Policy depends on settings that change while the app runs: src/proxy.ts sets it
const sharedHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Browsers only use HTTPS for this host for a year once they have seen it
  // over HTTPS (ignored on plain-HTTP responses, so local dev is unaffected)
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // E2E tests build into their own folder, so they don't disturb a running dev server
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // `npm run check` checks the types, so the build for the E2E tests doesn't.
  // Every other build does, above all the one for production.
  typescript: { ignoreBuildErrors: process.env.NEXT_DIST_DIR === ".next-e2e" },
  // The build also writes .next/standalone: the server with only the files it
  // loads, which the Docker image ships instead of the full node_modules
  output: "standalone",
  // No "X-Powered-By: Next.js": it only helps attackers pick exploits
  poweredByHeader: false,
  // Don't let `next dev` write AGENTS.md: neither the rules for AI agents nor
  // the reminders to upgrade Next.js
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Load unzipper (through exceljs) from node_modules instead of bundling it:
  // its S3 helper requires the optional @aws-sdk/client-s3, which the bundler
  // cannot resolve. The app never calls that helper.
  serverExternalPackages: ["unzipper"],
  headers: async () => [
    { source: "/(.*)", headers: sharedHeaders },
    {
      // Everything but the embeddable pages (isEmbedPath in src/lib/csp.ts),
      // where the CSP names the allowed domains: X-Frame-Options can't
      source: `/((?!(?:(?:${LOCALES.join("|")})/)?embed/).*)`,
      headers: [{ key: "X-Frame-Options", value: "DENY" }],
    },
  ],
};

// Tells next-intl where src/i18n/request.ts is
export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
