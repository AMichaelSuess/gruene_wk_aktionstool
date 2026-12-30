/** The address search: every address is looked up in the city of the chapter, and the city gives the map its place */
import { describe, it, expect, vi, afterEach } from "vitest";
import { findCity, geocodeAddress, zoomFor } from "@/lib/geocoding";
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

describe("findCity", () => {
  it("asks for a town, not for a street or a shop of that name", async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () =>
      Response.json([{ lat: "51.34", lon: "12.37", display_name: "Leipzig, Sachsen", boundingbox: ["51.23", "51.44", "12.23", "12.55"] }])
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await findCity(LEIPZIG, "Leipzig")).toEqual({ latitude: 51.34, longitude: 12.37, zoom: 11, name: "Leipzig, Sachsen" });
    const { searchParams } = new URL(fetchMock.mock.calls[0][0]);
    expect(searchParams.get("q")).toBe("Leipzig, Germany");
    expect(searchParams.get("featureType")).toBe("settlement");
  });

  it("nothing found → null, no answer → an error: the page says something else for each", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
    expect(await findCity(LEIPZIG, "Xqzvw")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    await expect(findCity(LEIPZIG, "Leipzig")).rejects.toThrow("503");
  });

  it.each([
    ["Berlin", ["52.338", "52.675", "13.088", "13.761"], 10],
    ["a small town", ["50.96", "50.99", "11.01", "11.05"], 14],
    ["a single point", ["51", "51", "12", "12"], 12],
    ["a whole state", ["50.1", "54.9", "9", "15"], 8],
    ["no size", undefined, 12],
  ])("%s fits on the map", (_name, boundingbox, zoom) => {
    expect(zoomFor(boundingbox)).toBe(zoom);
  });
});
