/**
 * Names of the districts: "Wahlkreis" with numbers or "Stadtbezirk" without,
 * depending on the settings of the chapter.
 */
import { describe, it, expect } from "vitest";
import { BERLIN_MITTE, LEIPZIG } from "../chapter-fixtures";
import {
  findDistrict,
  formatDistrict,
  formatDistrictWithLabel,
} from "@/lib/district-label";

describe("formatDistrict", () => {
  const east = { number: 3, name: "Ost" };

  it("shows number and name when numbers are shown", () => {
    expect(formatDistrict(BERLIN_MITTE, east)).toBe("3: Ost");
    expect(formatDistrictWithLabel(BERLIN_MITTE, east)).toBe("WK 3: Ost");
    expect(formatDistrictWithLabel(BERLIN_MITTE, east, "singular")).toBe("Wahlkreis 3: Ost");
  });

  it("shows only the name when the districts have no numbers", () => {
    expect(formatDistrict(LEIPZIG, east)).toBe("Ost");
    expect(formatDistrictWithLabel(LEIPZIG, east)).toBe("Stadtbezirk Ost");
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
    expect(findDistrict("Stadtbezirk Nordost", districts)?.id).toBe("district-2");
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
