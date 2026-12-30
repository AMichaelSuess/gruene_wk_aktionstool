import type { ChapterInfo } from "@/lib/chapter";
import { logError } from "@/lib/log";

/** Who is asking */
type Asking = Pick<ChapterInfo, "shortName" | "websiteUrl">;
type GeocodingChapter = Asking & Pick<ChapterInfo, "geocodingCity">;

interface GeocodingResult {
  latitude: number;
  longitude: number;
  displayName: string;
}

/** The fields of a Nominatim search result this module reads (all strings in its JSON) */
interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  /** South, north, west, east */
  boundingbox?: string[];
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TIMEOUT_MS = 5000;

// Nominatim's usage policy asks for an identifying User-Agent with a way to
// reach the operator, e.g. "B90GRUeNELeipzig-CampaignActions/1.0 (+https://www.gruene-leipzig.de)".
export function userAgent(chapter: Asking): string {
  const name =
    chapter.shortName
      .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue")
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[^a-zA-Z0-9]/g, "") || "GrueneActions";
  const site = chapter.websiteUrl.trim();
  const contact = site ? ` (+${/^https?:\/\//.test(site) ? site : `https://${site}`})` : "";
  return `${name}-CampaignActions/1.0${contact}`;
}

// Nominatim's usage policy allows at most one request per second. All calls
// in this process are queued so that imports cannot exceed it (and get the
// server's IP banned).
const MIN_INTERVAL_MS = 1100;
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await delay(wait);
    lastRequestAt = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined);
  return run;
}

export async function geocodeAddress(
  chapter: GeocodingChapter,
  address: string
): Promise<GeocodingResult | null> {
  return throttled(() => fetchGeocode(chapter, address));
}

/** The best match, null if there is none. Fails if the service doesn't answer */
async function search(asking: Asking, params: Record<string, string>): Promise<NominatimResult | null> {
  const query = new URLSearchParams({ ...params, format: "json", limit: "1" });
  try {
    return await request(asking, query);
  } catch (error) {
    // Without the address. Whoever saves an action gets no map point, and nobody would notice
    logError("warn", "GEOCODING_FAILED", error);
    throw error;
  }
}

async function request(asking: Asking, query: URLSearchParams): Promise<NominatimResult | null> {
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${query}`, {
    headers: { "User-Agent": userAgent(asking) },
    // A hanging Nominatim response must not hang the create/edit/import request
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The address search answered ${response.status}`);
  return ((await response.json()) as NominatimResult[]).at(0) ?? null;
}

async function fetchGeocode(chapter: GeocodingChapter, address: string): Promise<GeocodingResult | null> {
  try {
    const found = await search(chapter, { q: `${address}, ${chapter.geocodingCity}, Germany`, addressdetails: "1" });
    return found && { latitude: parseFloat(found.lat), longitude: parseFloat(found.lon), displayName: found.display_name };
  } catch {
    return null;
  }
}

/** For a place without a known size */
const CITY_ZOOM = 12;
// About the size of the map in the app, and the size of the whole world at zoom level 0
const MAP_PIXELS = 600;
const WORLD_PIXELS = 256;

/** The closest zoom level at which the whole area fits on the map */
export function zoomFor(boundingbox: string[] = []): number {
  const [south, north, west, east] = boundingbox.map(Number);
  // A degree of latitude takes more space on the map the further north it is
  const height = (north - south) / Math.cos((((north + south) / 2) * Math.PI) / 180);
  const degrees = Math.max(height, east - west);
  if (!(degrees > 0)) return CITY_ZOOM;
  const zoom = Math.floor(Math.log2((360 * MAP_PIXELS) / (WORLD_PIXELS * degrees)));
  return Math.min(15, Math.max(8, zoom));
}

/** A city or town with its place on the map, null if there is none. Fails if the service doesn't answer */
export async function findCity(asking: Asking, city: string) {
  const found = await throttled(() => search(asking, { q: `${city}, Germany`, featureType: "settlement" }));
  return found && { latitude: parseFloat(found.lat), longitude: parseFloat(found.lon), zoom: zoomFor(found.boundingbox), name: found.display_name };
}
