import type { Locale } from "@/i18n/locales";

/**
 * Tile server of the map. Default: the server of OpenStreetMap Germany (FOSSGIS e.V.,
 * servers in the EU). Its terms of use require license notices and a link for
 * reporting map errors, see
 * https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/
 *
 * Whoever changes it also changes the attribution, the provider named in both
 * privacy policies and mapTileProviderPrivacyUrl in src/lib/platform-config.ts.
 */
export const MAP_TILE_URL = "https://tile.openstreetmap.de/{z}/{x}/{y}.png";
/** Leaflet inserts it as HTML, so it must never come from the database */
export const MAP_ATTRIBUTION: Record<Locale, string> = {
  de:
    'Daten © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende ' +
    '(<a href="https://opendatacommons.org/licenses/odbl/index.html">ODbL</a>), ' +
    '<a href="https://creativecommons.org/licenses/by-sa/2.0/">CC-BY-SA</a>, ' +
    '<a href="https://openstreetmap.org/fixthemap">mitmachen/Fehler melden</a>',
  en:
    'Data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors ' +
    '(<a href="https://opendatacommons.org/licenses/odbl/index.html">ODbL</a>), ' +
    '<a href="https://creativecommons.org/licenses/by-sa/2.0/">CC-BY-SA</a>, ' +
    '<a href="https://openstreetmap.org/fixthemap">contribute/report errors</a>',
};

/**
 * Source for the CSP (img-src/connect-src) from the tile URL: scheme and host,
 * a subdomain placeholder {s} becomes "*". Only HTTPS is allowed.
 */
export function tileSourceForCsp(tileUrl: string): string {
  const match = /^https:\/\/([^/?#]+)\//.exec(tileUrl);
  if (!match) {
    throw new Error(`The tile URL must be an https URL: ${tileUrl}`);
  }
  const host = match[1].replace("{s}", "*");
  if (!/^(\*\.)?[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    throw new Error(`The tile URL has no valid host: ${tileUrl}`);
  }
  return `https://${host}`;
}
