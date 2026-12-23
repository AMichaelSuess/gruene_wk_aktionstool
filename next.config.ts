import type { NextConfig } from "next";
import { DEFAULT_MAP_TILE_URL, tileSourceForCsp } from "./src/lib/map-config";

const isDev = process.env.NODE_ENV === "development";
const allowedEmbedDomain = process.env.ALLOWED_EMBED_DOMAIN || "";
// Host of the map tile server, so the browser may load its tiles
const tiles = tileSourceForCsp(process.env.NEXT_PUBLIC_MAP_TILE_URL || DEFAULT_MAP_TILE_URL);

// In dev mode Turbopack requires 'unsafe-eval' and 'unsafe-inline' for HMR.
// In production the strict CSP is enforced.
const cspBase = (extra: string) =>
  isDev
    ? `default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${tiles}; connect-src 'self' ws: wss: ${tiles}; font-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'${extra}`
    : `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${tiles}; connect-src 'self' ${tiles}; font-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'${extra}`;

// Regular routes: no embedding allowed
const csp = cspBase("; frame-ancestors 'none'");

// Embed routes: embedding from allowed domain only
const frameAncestors = allowedEmbedDomain ? `'self' ${allowedEmbedDomain}` : "'self'";
const embedCsp = cspBase(`; frame-ancestors ${frameAncestors}`);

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
  // The build also writes .next/standalone: the server with only the files it
  // loads, which the Docker image ships instead of the full node_modules
  output: "standalone",
  // No "X-Powered-By: Next.js": it only helps attackers pick exploits
  poweredByHeader: false,
  // Don't let `next dev` write AGENTS.md when an AI agent starts it
  agentRules: false,
  // Load unzipper (through exceljs) from node_modules instead of bundling it:
  // its S3 helper requires the optional @aws-sdk/client-s3, which the bundler
  // cannot resolve. The app never calls that helper.
  serverExternalPackages: ["unzipper"],
  headers: async () => [
    {
      // All non-embed routes: full iframe lockdown
      source: "/((?!embed).*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        ...sharedHeaders,
        { key: "Content-Security-Policy", value: csp },
      ],
    },
    {
      // Embed routes: allow framing from ALLOWED_EMBED_DOMAIN only
      // No X-Frame-Options — CSP frame-ancestors takes precedence in modern browsers
      source: "/embed/(.*)",
      headers: [
        ...sharedHeaders,
        { key: "Content-Security-Policy", value: embedCsp },
      ],
    },
  ],
};

export default nextConfig;
