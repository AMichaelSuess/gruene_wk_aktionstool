/** Geocoding: the city of the chapter is appended to every address */
import { describe, it, expect, vi, afterEach } from "vitest";
import { geocodeAddress } from "@/lib/geocoding";
import { BERLIN_MITTE, LEIPZIG } from "../chapter-fixtures";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("geocodeAddress", () => {
  it.each([
    [BERLIN_MITTE, "Hohe Straße 58, Berlin, Germany"],
    [LEIPZIG, "Hohe Straße 58, Leipzig, Germany"],
  ])("searches in the city of the chapter", async (chapter, query) => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => Response.json([]));
    vi.stubGlobal("fetch", fetchMock);
    await geocodeAddress(chapter, "Hohe Straße 58");
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get("q")).toBe(query);
  });
});
