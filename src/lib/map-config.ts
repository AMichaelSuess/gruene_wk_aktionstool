/**
 * Initial view of the map as long as there are no actions with coordinates.
 * Default: Berlin-Mitte. Format of NEXT_PUBLIC_MAP_CENTER: "lat,lng"
 */

export const DEFAULT_MAP_CENTER: [number, number] = [52.5235, 13.4115];
export const DEFAULT_MAP_ZOOM = 13;

export function parseMapCenter(value: string | undefined): [number, number] {
  const [lat, lng] = (value ?? "").split(",").map((v) => parseFloat(v.trim()));
  if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
  return DEFAULT_MAP_CENTER;
}

export function parseMapZoom(value: string | undefined): number {
  return parseInt(value ?? "", 10) || DEFAULT_MAP_ZOOM;
}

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

// NEXT_PUBLIC_* variables must be referenced literally so that Next.js inlines them
export const MAP_CENTER = parseMapCenter(process.env.NEXT_PUBLIC_MAP_CENTER);
export const MAP_ZOOM = parseMapZoom(process.env.NEXT_PUBLIC_MAP_ZOOM);
export const MAP_TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || DEFAULT_MAP_TILE_URL;
// Inserted by Leaflet as HTML. Comes only from the build configuration, never from user data.
export const MAP_ATTRIBUTION = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || DEFAULT_MAP_ATTRIBUTION;
