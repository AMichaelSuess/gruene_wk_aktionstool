import type { Locale } from "@/i18n/locales";

/**
 * Tile server of the map. Default: the server of OpenStreetMap Germany (FOSSGIS e.V.,
 * servers in the EU). Its terms of use require license notices and a link for
 * reporting map errors, see
 * https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/
 *
 * Whoever changes NEXT_PUBLIC_MAP_TILE_URL also sets the matching attribution and
 * MAP_TILE_PROVIDER / MAP_TILE_PROVIDER_PRIVACY_URL for the privacy policy.
 */
export const DEFAULT_MAP_TILE_URL = "https://tile.openstreetmap.de/{z}/{x}/{y}.png";
export const DEFAULT_MAP_ATTRIBUTION =
  'Daten © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende ' +
  '(<a href="https://opendatacommons.org/licenses/odbl/index.html">ODbL</a>), ' +
  '<a href="https://creativecommons.org/licenses/by-sa/2.0/">CC-BY-SA</a>, ' +
  '<a href="https://openstreetmap.org/fixthemap">mitmachen/Fehler melden</a>';
const DEFAULT_MAP_ATTRIBUTION_EN =
  'Data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors ' +
  '(<a href="https://opendatacommons.org/licenses/odbl/index.html">ODbL</a>), ' +
  '<a href="https://creativecommons.org/licenses/by-sa/2.0/">CC-BY-SA</a>, ' +
  '<a href="https://openstreetmap.org/fixthemap">contribute/report errors</a>';

/** The default in the language of the page; a text from the environment stays as it is */
export function localMapAttribution(attribution: string, locale: Locale): string {
  return locale === "en" && attribution === DEFAULT_MAP_ATTRIBUTION ? DEFAULT_MAP_ATTRIBUTION_EN : attribution;
}

/**
 * Source for the CSP (img-src/connect-src) from the tile URL: scheme and host,
 * a subdomain placeholder {s} becomes "*". Only HTTPS is allowed.
 */
export function tileSourceForCsp(tileUrl: string): string {
  const match = /^https:\/\/([^/?#]+)\//.exec(tileUrl);
  if (!match) {
    throw new Error(`NEXT_PUBLIC_MAP_TILE_URL must be an https URL: ${tileUrl}`);
  }
  const host = match[1].replace("{s}", "*");
  if (!/^(\*\.)?[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    throw new Error(`NEXT_PUBLIC_MAP_TILE_URL has no valid host: ${tileUrl}`);
  }
  return `https://${host}`;
}
