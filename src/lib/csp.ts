import { splitPath } from "@/i18n/locales";
import { MAP_TILE_URL, tileSourceForCsp } from "@/lib/map-config";

/**
 * Content Security Policy of every response, set in src/proxy.ts: the embed
 * domains come from the settings of the chapter while the app runs.
 *
 * `embedDomains` null = the page can't be framed at all.
 */
export function contentSecurityPolicy({
  embedDomains,
  isDev = process.env.NODE_ENV === "development",
}: {
  embedDomains: string[] | null;
  isDev?: boolean;
}): string {
  // Host of the map tile server, so the browser may load its tiles
  const tiles = tileSourceForCsp(MAP_TILE_URL);
  return [
    "default-src 'self'",
    // In dev mode Turbopack needs 'unsafe-eval' and web sockets
    `script-src 'self' ${isDev ? "'unsafe-eval' " : ""}'unsafe-inline'`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: ${tiles}`,
    `connect-src 'self' ${isDev ? "ws: wss: " : ""}${tiles}`,
    "font-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    `frame-ancestors ${embedDomains ? ["'self'", ...embedDomains].join(" ") : "'none'"}`,
  ].join("; ");
}

/**
 * Only these pages may be shown in a frame, with or without a language in front.
 * next.config.ts leaves out X-Frame-Options for the same paths.
 */
export function isEmbedPath(pathname: string): boolean {
  return splitPath(pathname).path.startsWith("/embed/");
}
