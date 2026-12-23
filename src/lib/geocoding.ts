import { districtConfig } from "@/lib/district-config";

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
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TIMEOUT_MS = 5000;

// Nominatim's usage policy asks for an identifying User-Agent with a way to
// reach the operator, e.g. "B90GRUeNELeipzig-CampaignActions/1.0 (+https://www.gruene-leipzig.de)".
export function userAgent(): string {
  const name =
    districtConfig.orgShortName
      .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue")
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[^a-zA-Z0-9]/g, "") || "GrueneActions";
  const site = districtConfig.websiteUrl.trim();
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
  address: string
): Promise<GeocodingResult | null> {
  return throttled(() => fetchGeocode(address));
}

async function fetchGeocode(address: string): Promise<GeocodingResult | null> {
  try {
    const params = new URLSearchParams({
      q: `${address}, ${districtConfig.geocodingCity}, Germany`,
      format: "json",
      limit: "1",
      addressdetails: "1",
    });

    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?${params}`,
      {
        headers: { "User-Agent": userAgent() },
        // A hanging Nominatim response must not hang the create/edit/import request
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }
    );

    if (!response.ok) return null;

    const results = (await response.json()) as NominatimResult[];
    if (results.length === 0) return null;

    return {
      latitude: parseFloat(results[0].lat),
      longitude: parseFloat(results[0].lon),
      displayName: results[0].display_name,
    };
  } catch {
    return null;
  }
}

export async function geocodeAddresses(
  addresses: string[]
): Promise<(GeocodingResult | null)[]> {
  const results: (GeocodingResult | null)[] = [];

  for (const address of addresses) {
    // geocodeAddress already keeps to 1 request per second
    results.push(await geocodeAddress(address));
  }

  return results;
}
