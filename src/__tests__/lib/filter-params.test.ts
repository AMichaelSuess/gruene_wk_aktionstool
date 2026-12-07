import { describe, it, expect } from "vitest";
import { buildFilterParams, parseFilterParams, parseAktionIds, teilenPfad } from "@/lib/filter-params";
import type { FilterState } from "@/components/FilterBar";

const leer: FilterState = {
  geteilt: [],
  datum: "",
  datumBis: "",
  tageszeit: [],
  wahlkreise: [],
  kategorien: [],
};

describe("Filter in der URL (teilbare Links)", () => {
  it("stellt einen geteilten Link wieder her: parse(build(x)) === x", () => {
    const filters: FilterState = {
      geteilt: ["clx1abc", "e2e-aktion-oeffentlich"],
      datum: "2026-12-01",
      datumBis: "2026-12-24",
      tageszeit: ["vormittags", "abends"],
      wahlkreise: [1, 3],
      kategorien: ["WAHLKAMPFSTAND"],
    };
    const url = new URL(`http://localhost/?${buildFilterParams(filters)}`);
    expect(parseFilterParams(url.searchParams)).toEqual(filters);
  });

  it("ohne Parameter sind keine Filter gesetzt", () => {
    expect(parseFilterParams(new URLSearchParams())).toEqual(leer);
    expect(buildFilterParams(leer).toString()).toBe("");
  });

  it("ignoriert ungueltige Wahlkreis-Nummern", () => {
    expect(parseFilterParams(new URLSearchParams("district=1,abc,,0,2")).wahlkreise).toEqual([1, 2]);
  });
});

describe("Geteilte Aktionen", () => {
  it("der Teilen-Link setzt genau den Filter \"Mit dir geteilt\"", () => {
    const pfad = teilenPfad(["a1", "a2"]);
    expect(pfad).toBe("/?actions=a1,a2");
    const url = new URL(pfad, "http://localhost");
    expect(parseFilterParams(url.searchParams)).toEqual({ ...leer, geteilt: ["a1", "a2"] });
  });

  it("unpassende IDs fallen weg, doppelte zaehlen einmal, hoechstens 20", () => {
    expect(parseAktionIds("a1,,a 2,a1,<x>," + "x".repeat(41) + ",a3")).toEqual(["a1", "a3"]);
    const viele = Array.from({ length: 25 }, (_, i) => `id${i}`);
    expect(parseAktionIds(viele.join(","))).toEqual(viele.slice(0, 20));
    expect(parseAktionIds(null)).toEqual([]);
  });
});
