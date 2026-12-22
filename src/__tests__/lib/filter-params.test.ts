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

describe("filters in the URL (shareable links)", () => {
  it("restores a shared link: parse(build(x)) === x", () => {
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

  it("without parameters no filters are set", () => {
    expect(parseFilterParams(new URLSearchParams())).toEqual(empty);
    expect(buildFilterParams(empty).toString()).toBe("");
  });

  it("ignores invalid district numbers", () => {
    expect(parseFilterParams(new URLSearchParams("district=1,abc,,0,2")).districts).toEqual([1, 2]);
  });
});

describe("shared actions", () => {
  it("the share link sets exactly the filter \"Mit dir geteilt\"", () => {
    const path = sharePath(["a1", "a2"]);
    expect(path).toBe("/?actions=a1,a2");
    const url = new URL(path, "http://localhost");
    expect(parseFilterParams(url.searchParams)).toEqual({ ...empty, sharedIds: ["a1", "a2"] });
  });

  it("invalid IDs are dropped, duplicates count once, at most 20", () => {
    expect(parseActionIds("a1,,a 2,a1,<x>," + "x".repeat(41) + ",a3")).toEqual(["a1", "a3"]);
    const many = Array.from({ length: 25 }, (_, i) => `id${i}`);
    expect(parseActionIds(many.join(","))).toEqual(many.slice(0, 20));
    expect(parseActionIds(null)).toEqual([]);
  });
});
