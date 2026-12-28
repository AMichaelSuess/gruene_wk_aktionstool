/**
 * Names of the districts: "Wahlkreis" with numbers or "Stadtbezirk" without,
 * depending on the settings of the chapter.
 */
import { describe, it, expect } from "vitest";
import { BERLIN_MITTE, LEIPZIG } from "../chapter-fixtures";
import { translator } from "@/i18n/messages";
import { findDistrict } from "@/lib/district-match";
import { labels } from "@/lib/labels";

describe("formatDistrict", () => {
  const east = { number: 3, name: "Ost" };
  const berlin = labels(translator("de"), BERLIN_MITTE);
  const leipzig = labels(translator("de"), LEIPZIG);

  it("shows number and name when numbers are shown", () => {
    expect(berlin.formatDistrict(east)).toBe("3: Ost");
    expect(berlin.formatDistrictWithLabel(east)).toBe("WK 3: Ost");
    expect(berlin.formatDistrictWithLabel(east, "singular")).toBe("Wahlkreis 3: Ost");
  });

  it("shows only the name when the districts have no numbers", () => {
    expect(leipzig.formatDistrict(east)).toBe("Ost");
    expect(leipzig.formatDistrictWithLabel(east)).toBe("Stadtbezirk Ost");
  });

  it("uses the English words on English pages", () => {
    const [berlinEn, leipzigEn] = [BERLIN_MITTE, LEIPZIG].map((chapter) => labels(translator("en"), chapter));
    expect(berlinEn.formatDistrictWithLabel(east)).toBe("District 3: Ost");
    expect(leipzigEn.formatDistrictWithLabel(east)).toBe("City district Ost");
    expect(leipzigEn.formatDistrict(null)).toBe("All city districts");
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
    expect(findDistrict("Electoral district 2", districts)?.id).toBe("district-2");
    expect(findDistrict("City district Mitte", districts)?.id).toBe("district-1");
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
