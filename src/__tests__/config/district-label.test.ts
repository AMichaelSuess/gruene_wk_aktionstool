/**
 * Configuration tests: label of the district unit
 *
 * Checks that "Wahlkreis" can be renamed via environment variables
 * (e.g. "Stadtbezirk") and that the defaults stay unchanged.
 */
import { describe, it, expect } from "vitest";
import {
  findDistrict,
  formatDistrict,
  formatDistrictWithLabel,
  parseShowNumbers,
  parseDistrictLabels,
} from "@/lib/district-label";

describe("parseDistrictLabels", () => {
  it('uses "Wahlkreis" / "Wahlkreise" / "WK" without configuration', () => {
    expect(parseDistrictLabels(undefined, undefined, undefined)).toEqual({
      singular: "Wahlkreis",
      plural: "Wahlkreise",
      short: "WK",
    });
    expect(parseDistrictLabels("  ", "", "")).toEqual({
      singular: "Wahlkreis",
      plural: "Wahlkreise",
      short: "WK",
    });
  });

  it("derives plural and short form from a custom singular", () => {
    expect(parseDistrictLabels("Stadtbezirk", undefined, undefined)).toEqual({
      singular: "Stadtbezirk",
      plural: "Stadtbezirke",
      short: "Stadtbezirk",
    });
  });

  it("keeps an explicitly set plural and short form", () => {
    expect(parseDistrictLabels(" Region ", "Regionen", "Reg.")).toEqual({
      singular: "Region",
      plural: "Regionen",
      short: "Reg.",
    });
  });
});

describe("parseShowNumbers", () => {
  it("shows numbers without configuration", () => {
    expect(parseShowNumbers(undefined)).toBe(true);
    expect(parseShowNumbers("")).toBe(true);
    expect(parseShowNumbers("true")).toBe(true);
  });

  it('hides numbers for false/0/"nein"', () => {
    for (const value of ["false", " FALSE ", "0", "nein", "off"]) {
      expect(parseShowNumbers(value)).toBe(false);
    }
  });
});

describe("formatDistrict", () => {
  const east = { number: 3, name: "Ost" };

  it("shows number and name when numbers are shown", () => {
    expect(formatDistrict(east, true)).toBe("3: Ost");
    expect(formatDistrictWithLabel(east, "WK", true)).toBe("WK 3: Ost");
  });

  it("shows only the name when the districts have no numbers", () => {
    expect(formatDistrict(east, false)).toBe("Ost");
    expect(formatDistrictWithLabel(east, "Stadtbezirk", false)).toBe("Stadtbezirk Ost");
  });
});

describe("findDistrict (Excel import)", () => {
  const districts = [
    { id: "district-1", number: 1, name: "Mitte" },
    { id: "district-2", number: 2, name: "Nordost" },
    { id: "district-8", number: 8, name: "Alt-West" },
  ];

  it("finds by number", () => {
    expect(findDistrict(2, districts)?.id).toBe("district-2");
    expect(findDistrict("8", districts)?.id).toBe("district-8");
  });

  it("finds by name, ignoring case and whitespace", () => {
    expect(findDistrict("Nordost", districts)?.id).toBe("district-2");
    expect(findDistrict("  alt-west ", districts)?.id).toBe("district-8");
  });

  it("understands the spellings from the UI and the export", () => {
    expect(findDistrict("Wahlkreis Mitte", districts)?.id).toBe("district-1");
    expect(findDistrict("WK 2", districts)?.id).toBe("district-2");
    expect(findDistrict("8: Alt-West", districts)?.id).toBe("district-8");
  });

  it("returns nothing for unknown values or empty cells", () => {
    expect(findDistrict("Süd", districts)).toBeUndefined();
    expect(findDistrict(5, districts)).toBeUndefined();
    expect(findDistrict("", districts)).toBeUndefined();
    expect(findDistrict(undefined, districts)).toBeUndefined();
  });
});
