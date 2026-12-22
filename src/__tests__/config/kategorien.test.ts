/**
 * Konfigurationstests: Aktions-Kategorien
 *
 * Prüft, dass die zentrale Kategorienliste zum Prisma-Enum passt, dass
 * Excel-Import und Validierung alle Kategorien kennen und dass die frühere
 * Kategorie "Straße" weiterhin als "Infostand" importiert wird.
 */
import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { ActionCategory } from "@prisma/client";
import {
  CATEGORIES,
  CATEGORY_VALUES,
  categoryLabel,
  parseCategory,
} from "@/lib/kategorien";
import { excelRowSchema } from "@/lib/validators";
import { createTemplateExcel, formatSignalInfo, parseExcelFile } from "@/lib/excel";
import { districtConfig } from "@/lib/district-config";
import { findDistrict } from "@/lib/wahlkreis-label";
import { toIssues } from "@/lib/api-response";
import { issueText } from "@/lib/error-text";

const EXPECTED = [
  { value: "CANVASSING", label: "Haustür" },
  { value: "FLYERING", label: "Flyern" },
  { value: "INFO_STAND", label: "Infostand" },
  { value: "POSTERING", label: "Plakatieren" },
  { value: "DISCUSSION", label: "Diskussion" },
  { value: "OTHER", label: "Sonstiges" },
];

describe("Kategorienliste", () => {
  it("enthält genau die sechs Kategorien in der Anzeige-Reihenfolge", () => {
    expect(CATEGORIES).toEqual(EXPECTED);
  });

  it("KATEGORIE_VALUES stimmt mit KATEGORIEN überein", () => {
    expect([...CATEGORY_VALUES]).toEqual(CATEGORIES.map((k) => k.value));
  });

  it("stimmt mit dem Prisma-Enum AktionKategorie überein", () => {
    expect([...CATEGORY_VALUES].sort()).toEqual(Object.values(ActionCategory).sort());
  });

  it("enthält die frühere Kategorie STRASSE nicht mehr", () => {
    expect(CATEGORY_VALUES).not.toContain("STRASSE");
  });
});

describe("kategorieLabel", () => {
  it.each(EXPECTED)("$value → $label", ({ value, label }) => {
    expect(categoryLabel(value)).toBe(label);
  });

  it("gibt unbekannte Werte unverändert zurück", () => {
    expect(categoryLabel("UNBEKANNT")).toBe("UNBEKANNT");
  });

  it("gibt bei fehlendem Wert einen Leerstring zurück", () => {
    expect(categoryLabel(null)).toBe("");
    expect(categoryLabel(undefined)).toBe("");
    expect(categoryLabel("")).toBe("");
  });
});

describe("parseKategorie", () => {
  it.each(EXPECTED)("erkennt Enum-Wert und Label von $label", ({ value, label }) => {
    expect(parseCategory(value)).toBe(value);
    expect(parseCategory(label)).toBe(value);
  });

  it.each([
    ["haustür", "CANVASSING"],
    ["Haustuer", "CANVASSING"],
    ["  HAUSTÜR  ", "CANVASSING"],
    ["Haustürwahlkampf", "CANVASSING"],
    ["flyern", "FLYERING"],
    ["Flyer", "FLYERING"],
    ["Flyer verteilen", "FLYERING"],
    ["INFOSTAND", "INFO_STAND"],
    ["Infostände", "INFO_STAND"],
    ["plakatieren", "POSTERING"],
    ["Plakate", "POSTERING"],
    ["Plakatierung", "POSTERING"],
    ["diskussion", "DISCUSSION"],
    ["Diskussionsveranstaltung", "DISCUSSION"],
    ["Podium", "DISCUSSION"],
    ["Wahlpodium", "DISCUSSION"],
    ["Podiumsdiskussion", "DISCUSSION"],
    ["sonstige", "OTHER"],
  ])("erkennt Schreibweise %j", (input, expected) => {
    expect(parseCategory(input)).toBe(expected);
  });

  it.each(["Straße", "Strasse", "STRASSE", "Straßenwahlkampf"])(
    "ordnet die frühere Kategorie %j dem Infostand zu",
    (input) => {
      expect(parseCategory(input)).toBe("INFO_STAND");
    }
  );

  it.each(["", "   ", "Quatsch", "Telefonieren"])("lehnt %j ab", (input) => {
    expect(parseCategory(input)).toBeNull();
  });

  it("lehnt null und undefined ab", () => {
    expect(parseCategory(null)).toBeNull();
    expect(parseCategory(undefined)).toBeNull();
  });
});

describe("excelRowSchema: Kategorie", () => {
  const row = {
    title: "Testaktion",
    date: "15.04.2026",
    startTime: "10:00",
    endTime: "12:00",
    address: "Alexanderplatz 1, 10178 Berlin",
    district: 1,
    contactName: "Max Mustermann",
    contactEmail: "max@example.com",
    contactPhone: "030 1234567",
  };

  it.each(CATEGORY_VALUES)("akzeptiert %s", (category) => {
    expect(excelRowSchema.safeParse({ ...row, category }).success).toBe(true);
  });

  it("lehnt STRASSE ab und nennt alle erlaubten Kategorien", () => {
    const result = excelRowSchema.safeParse({ ...row, category: "STRASSE" });
    expect(result.success).toBe(false);
    const message = issueText(toIssues(result.error!)[0], { context: "excel" });
    expect(message).toBe(
      "Kategorie fehlt oder ungültig (erlaubt: Haustür, Flyern, Infostand, Plakatieren, Diskussion, Sonstiges)"
    );
  });
});

describe("formatSignalInfo: Emoji je Kategorie", () => {
  function signal(category?: string) {
    return formatSignalInfo("Mi, 15.04.", "10:00", "12:00", "Test", "Alexanderplatz 1", "Max", category);
  }

  it.each([
    ["Haustür", "🚪"],
    ["Flyern", "📄"],
    ["Infostand", "📢"],
    ["Plakatieren", "🪧"],
    ["Diskussion", "🎤"],
    ["Sonstiges", "▶️"],
  ])("%s → %s", (label, emoji) => {
    expect(signal(label)).toContain(`Uhr ${emoji} Test`);
  });

  it("nutzt für unbekannte oder fehlende Kategorien das Sonstiges-Emoji", () => {
    expect(signal("Unbekannt")).toContain("Uhr ▶️ Test");
    expect(signal(undefined)).toContain("Uhr ▶️ Test");
  });
});

describe("Excel-Import: Kategorie-Spalte", () => {
  async function runImport(categories: string[]) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Aktionen");
    sheet.addRow(["Titel", "Kategorie"]);
    for (const k of categories) sheet.addRow([`Aktion ${k}`, k]);
    const buffer = await workbook.xlsx.writeBuffer();
    return parseExcelFile(buffer as ArrayBuffer);
  }

  it("übersetzt Labels in Enum-Werte, auch die frühere Kategorie Straße", async () => {
    const rows = await runImport(["Haustür", "Flyern", "Infostand", "Plakatieren", "Diskussion", "Sonstiges", "Straße"]);
    expect(rows.map((r) => r.category)).toEqual([
      "CANVASSING",
      "FLYERING",
      "INFO_STAND",
      "POSTERING",
      "DISCUSSION",
      "OTHER",
      "INFO_STAND",
    ]);
  });

  it("reicht unbekannte Werte unverändert durch, damit die Vorschau einen Fehler zeigt", async () => {
    const rows = await runImport(["Quatsch"]);
    expect(rows[0].category).toBe("Quatsch");
  });

  it("die Beispielzeile der Vorlage ist ein gültiger Infostand", async () => {
    const template = await createTemplateExcel();
    const rows = await parseExcelFile(new Uint8Array(template).buffer);
    expect(rows).toHaveLength(1);
    expect(rows[0].category).toBe("INFO_STAND");
    // Wie in der Upload-Route: Name oder Nummer des Wahlkreises erst zuordnen.
    // Je nach NEXT_PUBLIC_DISTRICT_NUMBERS enthält die Vorlage "1" oder einen Namen.
    const district = findDistrict(rows[0].district, districtConfig.districts);
    expect(district).toBeDefined();
    expect(excelRowSchema.safeParse({ ...rows[0], district: district?.number }).success).toBe(true);
  });
});
