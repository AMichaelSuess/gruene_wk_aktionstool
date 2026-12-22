/**
 * Golden master of the Excel import: what parseExcelFile reads from a filled
 * template, stored in src/__tests__/golden/excel-import/. The rows cover the
 * ways people fill in the template: Excel dates and times as well as typed
 * text, email addresses that Excel turned into mail links, partly bold text,
 * both team separators and an unknown category.
 *
 * After an intended change: `npx vitest run src/__tests__/golden -u`, then
 * review the diff. Renamed fields show up as renamed keys; the values must
 * stay the same.
 */
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMPORT_TIMEOUT, importPinned, unpinEnv } from "./pinned-env";

type Excel = typeof import("@/lib/excel");
let excel: Excel;

beforeAll(async () => {
  excel = await importPinned(() => import("@/lib/excel"));
}, IMPORT_TIMEOUT);

afterAll(unpinEnv);

const HEADER = [
  "Titel",
  "Beschreibung",
  "Datum",
  "Startzeit",
  "Endzeit",
  "Adresse",
  "Wahlkreis",
  "Kategorie",
  "Ansprechperson Name",
  "Ansprechperson E-Mail",
  "Ansprechperson Telefon",
  "Max. Teilnehmer",
  "Teams",
];

/** A time of day as Excel stores it: a date on 1899-12-30 */
const excelTime = (hhmm: string) => new Date(`1899-12-30T${hhmm}:00Z`);

const ROWS: ExcelJS.CellValue[][] = [
  [
    "Infostand am Leopoldplatz",
    "Flyer und Gespräche",
    new Date("2027-03-06T00:00:00Z"),
    excelTime("10:00"),
    excelTime("13:00"),
    "Leopoldplatz, 13353 Berlin",
    5,
    "Infostand",
    "Erna Kontakt",
    { text: "erna@example.org", hyperlink: "mailto:erna@example.org" },
    "030 1234567",
    8,
    "Team Mitte, Bezirksteam BVV",
  ],
  [
    "  Haustür Wedding  ",
    { richText: [{ text: "Bitte " }, { font: { bold: true }, text: "pünktlich" }, { text: " sein" }] },
    "07.03.2027",
    "17:30",
    "19:00",
    "Badstraße 1",
    "2",
    "Haustür",
    "Kai Kontakt",
    "kai@example.org",
    "+49 170 7654321",
    null,
    "Team Mitte; Bezirksteam BVV",
  ],
  [
    "Grillfest",
    null,
    "2027-03-08",
    "18:00",
    "22:00",
    "Volkspark Rehberge",
    "Alle",
    "Grillfest",
    "Ute Probe",
    "ute@example.org",
    "030 999",
    "zwanzig",
    null,
  ],
];

async function filledTemplate(): Promise<ArrayBuffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Aktionen");
  sheet.addRow(HEADER);
  for (const row of ROWS) sheet.addRow(row);
  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

describe("Golden master: Excel import", () => {
  it("reads a filled template", async () => {
    const rows = await excel.parseExcelFile(await filledTemplate());
    await expect(JSON.stringify(rows, null, 2) + "\n").toMatchFileSnapshot("./excel-import/parsed-rows.json");
  });
});
