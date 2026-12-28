/**
 * Configuration tests: action categories
 *
 * Checks that the central category list matches the Prisma enum, that the
 * Excel import and validation know every category and that the former
 * category "Straße" is still imported as "Infostand".
 */
import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { ActionCategory } from "@prisma/client";
import {
  CATEGORY_VALUES,
  parseCategory,
} from "@/lib/categories";
import { excelRowSchema } from "@/lib/validators";
import { createTemplateExcel, formatSignalInfo, parseExcelFile } from "@/lib/excel";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { translator } from "@/i18n/messages";
import { findDistrict } from "@/lib/district-match";
import { labels } from "@/lib/labels";
import { toIssues } from "@/lib/api-response";
import { errorTexts } from "@/lib/error-text";

const { categoryLabel, categoryOptions } = labels(translator("de"), BERLIN_MITTE);

const EXPECTED = [
  { value: "CANVASSING", label: "Haustür" },
  { value: "FLYERING", label: "Flyern" },
  { value: "INFO_STAND", label: "Infostand" },
  { value: "POSTERING", label: "Plakatieren" },
  { value: "DISCUSSION", label: "Diskussion" },
  { value: "OTHER", label: "Sonstiges" },
];

describe("Category list", () => {
  it("contains exactly the six categories in display order", () => {
    expect(categoryOptions).toEqual(EXPECTED);
  });

  it("matches the Prisma enum ActionCategory", () => {
    expect([...CATEGORY_VALUES].sort()).toEqual(Object.values(ActionCategory).sort());
  });

  it("no longer contains the former category STRASSE", () => {
    expect(CATEGORY_VALUES).not.toContain("STRASSE");
  });
});

describe("categoryLabel", () => {
  it.each(EXPECTED)("$value → $label", ({ value, label }) => {
    expect(categoryLabel(value)).toBe(label);
  });

  it("returns unknown values unchanged", () => {
    expect(categoryLabel("UNKNOWN")).toBe("UNKNOWN");
  });

  it("returns an empty string for a missing value", () => {
    expect(categoryLabel(null)).toBe("");
    expect(categoryLabel(undefined)).toBe("");
    expect(categoryLabel("")).toBe("");
  });
});

describe("parseCategory", () => {
  it.each(EXPECTED)("recognizes the enum value and label of $label", ({ value, label }) => {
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
  ])("recognizes the spelling %j", (input, expected) => {
    expect(parseCategory(input)).toBe(expected);
  });

  it.each(["Straße", "Strasse", "STRASSE", "Straßenwahlkampf"])(
    'maps the former category %j to "Infostand"',
    (input) => {
      expect(parseCategory(input)).toBe("INFO_STAND");
    }
  );

  it.each(["", "   ", "Quatsch", "Telefonieren"])("rejects %j", (input) => {
    expect(parseCategory(input)).toBeNull();
  });

  it("rejects null and undefined", () => {
    expect(parseCategory(null)).toBeNull();
    expect(parseCategory(undefined)).toBeNull();
  });
});

describe("excelRowSchema: category", () => {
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

  it.each(CATEGORY_VALUES)("accepts %s", (category) => {
    expect(excelRowSchema.safeParse({ ...row, category }).success).toBe(true);
  });

  it("rejects STRASSE and lists all allowed categories", () => {
    const result = excelRowSchema.safeParse({ ...row, category: "STRASSE" });
    expect(result.success).toBe(false);
    const message = errorTexts(translator("de"), BERLIN_MITTE).issueText(toIssues(result.error!)[0], { context: "excel" });
    expect(message).toBe(
      "Kategorie fehlt oder ungültig (erlaubt: Haustür, Flyern, Infostand, Plakatieren, Diskussion, Sonstiges)"
    );
  });
});

describe("formatSignalInfo: emoji per category", () => {
  function signal(category?: ActionCategory) {
    const action = { date: new Date("2026-04-15"), startTime: "10:00", endTime: "12:00", title: "Test", address: "Alexanderplatz 1", contactName: "Max" };
    return formatSignalInfo("de", { ...action, category });
  }

  it.each([
    ["CANVASSING", "🚪"],
    ["FLYERING", "📄"],
    ["INFO_STAND", "📢"],
    ["POSTERING", "🪧"],
    ["DISCUSSION", "🎤"],
    ["OTHER", "▶️"],
  ] as const)("%s → %s", (category, emoji) => {
    expect(signal(category)).toContain(`Uhr ${emoji} Test`);
  });

  it('uses the "Sonstiges" emoji without a category', () => {
    expect(signal(undefined)).toContain("Uhr ▶️ Test");
  });
});

describe("Excel import: category column", () => {
  async function runImport(categories: string[]) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Aktionen");
    sheet.addRow(["Titel", "Kategorie"]);
    for (const k of categories) sheet.addRow([`Aktion ${k}`, k]);
    const buffer = await workbook.xlsx.writeBuffer();
    return parseExcelFile(buffer as ArrayBuffer);
  }

  it('translates labels into enum values, including the former category "Straße"', async () => {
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

  it("passes unknown values through unchanged so that the preview shows an error", async () => {
    const rows = await runImport(["Quatsch"]);
    expect(rows[0].category).toBe("Quatsch");
  });

  it("the example row of the template is a valid info stand", async () => {
    const districts = [{ number: 1, name: "Mitte" }];
    const template = await createTemplateExcel("de", BERLIN_MITTE, districts);
    const rows = await parseExcelFile(new Uint8Array(template).buffer);
    expect(rows).toHaveLength(1);
    expect(rows[0].category).toBe("INFO_STAND");
    // As in the upload route: match the district name or number first.
    // Depending on the settings the template contains "1" or a name.
    const district = findDistrict(rows[0].district, districts);
    expect(district).toBeDefined();
    expect(excelRowSchema.safeParse({ ...rows[0], district: district?.number }).success).toBe(true);
  });
});
