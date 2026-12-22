/**
 * Konfigurationstests: Bezeichnung der Gebietseinheit
 *
 * Prüft, dass "Wahlkreis" über Umgebungsvariablen umbenannt werden kann
 * (z. B. "Stadtbezirk") und die Defaults unverändert bleiben.
 */
import { describe, it, expect } from "vitest";
import {
  findDistrict,
  formatDistrict,
  formatDistrictWithLabel,
  parseShowNumbers,
  parseDistrictLabels,
} from "@/lib/wahlkreis-label";

describe("parseWahlkreisLabels", () => {
  it("verwendet ohne Konfiguration 'Wahlkreis' / 'Wahlkreise' / 'WK'", () => {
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

  it("leitet Mehrzahl und Kurzform aus einer eigenen Einzahl ab", () => {
    expect(parseDistrictLabels("Stadtbezirk", undefined, undefined)).toEqual({
      singular: "Stadtbezirk",
      plural: "Stadtbezirke",
      short: "Stadtbezirk",
    });
  });

  it("übernimmt explizit gesetzte Mehrzahl und Kurzform", () => {
    expect(parseDistrictLabels(" Region ", "Regionen", "Reg.")).toEqual({
      singular: "Region",
      plural: "Regionen",
      short: "Reg.",
    });
  });
});

describe("parseNummernAnzeigen", () => {
  it("zeigt Nummern ohne Konfiguration an", () => {
    expect(parseShowNumbers(undefined)).toBe(true);
    expect(parseShowNumbers("")).toBe(true);
    expect(parseShowNumbers("true")).toBe(true);
  });

  it("blendet Nummern bei false/0/nein aus", () => {
    for (const value of ["false", " FALSE ", "0", "nein", "off"]) {
      expect(parseShowNumbers(value)).toBe(false);
    }
  });
});

describe("formatWahlkreis", () => {
  const east = { number: 3, name: "Ost" };

  it("zeigt Nummer und Name, wenn Nummern angezeigt werden", () => {
    expect(formatDistrict(east, true)).toBe("3: Ost");
    expect(formatDistrictWithLabel(east, "WK", true)).toBe("WK 3: Ost");
  });

  it("zeigt nur den Namen, wenn die Gebiete keine Nummern tragen", () => {
    expect(formatDistrict(east, false)).toBe("Ost");
    expect(formatDistrictWithLabel(east, "Stadtbezirk", false)).toBe("Stadtbezirk Ost");
  });
});

describe("findWahlkreis (Excel-Import)", () => {
  const districts = [
    { id: "wk-1", number: 1, name: "Mitte" },
    { id: "wk-2", number: 2, name: "Nordost" },
    { id: "wk-8", number: 8, name: "Alt-West" },
  ];

  it("findet per Nummer", () => {
    expect(findDistrict(2, districts)?.id).toBe("wk-2");
    expect(findDistrict("8", districts)?.id).toBe("wk-8");
  });

  it("findet per Name, unabhängig von Groß-/Kleinschreibung und Leerzeichen", () => {
    expect(findDistrict("Nordost", districts)?.id).toBe("wk-2");
    expect(findDistrict("  alt-west ", districts)?.id).toBe("wk-8");
  });

  it("versteht die Schreibweisen aus Oberfläche und Export", () => {
    expect(findDistrict("Wahlkreis Mitte", districts)?.id).toBe("wk-1");
    expect(findDistrict("WK 2", districts)?.id).toBe("wk-2");
    expect(findDistrict("8: Alt-West", districts)?.id).toBe("wk-8");
  });

  it("liefert nichts für Unbekanntes oder leere Zellen", () => {
    expect(findDistrict("Süd", districts)).toBeUndefined();
    expect(findDistrict(5, districts)).toBeUndefined();
    expect(findDistrict("", districts)).toBeUndefined();
    expect(findDistrict(undefined, districts)).toBeUndefined();
  });
});
