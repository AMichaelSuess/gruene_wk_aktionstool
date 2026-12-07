import { describe, it, expect } from "vitest";
import { buildFilterParams, parseFilterParams } from "@/lib/filter-params";
import type { FilterState } from "@/components/FilterBar";

const leer: FilterState = { datum: "", datumBis: "", tageszeit: [], wahlkreise: [], kategorien: [] };

describe("Filter in der URL (teilbare Links)", () => {
  it("stellt einen geteilten Link wieder her: parse(build(x)) === x", () => {
    const filters: FilterState = {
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
