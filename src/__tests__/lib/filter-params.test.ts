import { describe, it, expect } from "vitest";
import { buildFilterParams, parseFilterParams, parseActionIds, sharePath } from "@/lib/filter-params";
import type { FilterState } from "@/components/FilterBar";

const empty: FilterState = {
  sharedIds: [],
  date: "",
  dateTo: "",
  timeOfDay: [],
  districts: [],
  categories: [],
};

describe("Filter in der URL (teilbare Links)", () => {
  it("stellt einen geteilten Link wieder her: parse(build(x)) === x", () => {
    const filters: FilterState = {
      sharedIds: ["clx1abc", "e2e-aktion-oeffentlich"],
      date: "2026-12-01",
      dateTo: "2026-12-24",
      timeOfDay: ["morning", "evening"],
      districts: [1, 3],
      categories: ["WAHLKAMPFSTAND"],
    };
    const url = new URL(`http://localhost/?${buildFilterParams(filters)}`);
    expect(parseFilterParams(url.searchParams)).toEqual(filters);
  });

  it("ohne Parameter sind keine Filter gesetzt", () => {
    expect(parseFilterParams(new URLSearchParams())).toEqual(empty);
    expect(buildFilterParams(empty).toString()).toBe("");
  });

  it("ignoriert ungueltige Wahlkreis-Nummern", () => {
    expect(parseFilterParams(new URLSearchParams("district=1,abc,,0,2")).districts).toEqual([1, 2]);
  });
});

describe("Geteilte Aktionen", () => {
  it("der Teilen-Link setzt genau den Filter \"Mit dir geteilt\"", () => {
    const path = sharePath(["a1", "a2"]);
    expect(path).toBe("/?actions=a1,a2");
    const url = new URL(path, "http://localhost");
    expect(parseFilterParams(url.searchParams)).toEqual({ ...empty, sharedIds: ["a1", "a2"] });
  });

  it("unpassende IDs fallen weg, doppelte zaehlen einmal, hoechstens 20", () => {
    expect(parseActionIds("a1,,a 2,a1,<x>," + "x".repeat(41) + ",a3")).toEqual(["a1", "a3"]);
    const many = Array.from({ length: 25 }, (_, i) => `id${i}`);
    expect(parseActionIds(many.join(","))).toEqual(many.slice(0, 20));
    expect(parseActionIds(null)).toEqual([]);
  });
});
