/**
 * Configuration tests: map view and geocoding city
 *
 * Checks that the map center/zoom and the city appended when geocoding
 * are configurable via environment variables and have sensible defaults.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  parseMapCenter,
  parseMapZoom,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
} from "@/lib/map-config";

describe("parseMapCenter", () => {
  it("parses 'lat,lng'", () => {
    expect(parseMapCenter("51.3397,12.3731")).toEqual([51.3397, 12.3731]);
  });

  it("tolerates spaces", () => {
    expect(parseMapCenter(" 51.3397 , 12.3731 ")).toEqual([51.3397, 12.3731]);
  });

  it("falls back to Berlin-Mitte when the value is missing", () => {
    expect(parseMapCenter(undefined)).toEqual(DEFAULT_MAP_CENTER);
    expect(parseMapCenter("")).toEqual(DEFAULT_MAP_CENTER);
  });

  it("falls back to Berlin-Mitte when the value is invalid", () => {
    expect(parseMapCenter("Leipzig")).toEqual(DEFAULT_MAP_CENTER);
    expect(parseMapCenter("51.3397")).toEqual(DEFAULT_MAP_CENTER);
  });
});

describe("parseMapZoom", () => {
  it("parses a number", () => {
    expect(parseMapZoom("12")).toBe(12);
  });

  it("falls back to the default when the value is missing or invalid", () => {
    expect(parseMapZoom(undefined)).toBe(DEFAULT_MAP_ZOOM);
    expect(parseMapZoom("abc")).toBe(DEFAULT_MAP_ZOOM);
  });
});

describe("geocodeAddress appends the configured city", () => {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<{ ok: boolean; json: () => Promise<unknown> }>>();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("GEOCODING_CITY", "");
    vi.stubEnv("ADDRESS_CITY", "");
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => [{ lat: "51.34", lon: "12.37", display_name: "Test" }],
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function geocodeQuery(): Promise<string | null> {
    const { geocodeAddress } = await import("@/lib/geocoding");
    await geocodeAddress("Hohe Straße 58");
    const url = new URL(fetchMock.mock.calls[0][0]);
    return url.searchParams.get("q");
  }

  it("uses GEOCODING_CITY if set", async () => {
    vi.stubEnv("GEOCODING_CITY", "Leipzig");
    vi.stubEnv("ADDRESS_CITY", "Berlin");
    expect(await geocodeQuery()).toBe("Hohe Straße 58, Leipzig, Germany");
  });

  it("falls back to ADDRESS_CITY", async () => {
    vi.stubEnv("ADDRESS_CITY", "Leipzig");
    expect(await geocodeQuery()).toBe("Hohe Straße 58, Leipzig, Germany");
  });

  it("falls back to Berlin without configuration", async () => {
    expect(await geocodeQuery()).toBe("Hohe Straße 58, Berlin, Germany");
  });
});
