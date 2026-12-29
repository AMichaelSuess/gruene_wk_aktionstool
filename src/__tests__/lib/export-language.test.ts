/** Downloads in both languages, and an import that reads them all. */
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { MESSAGES } from "@/i18n/messages";
import { googleCalendarUrl, icsFile, icsFileName } from "@/lib/calendar";
import { CATEGORY_VALUES, parseCategory } from "@/lib/categories";
import { findDistrict, isAllDistricts } from "@/lib/district-match";
import { downloadLocale, downloadPath } from "@/lib/download-locale";
import {
  convertDateToISO,
  createActionsExcel,
  createActionsTxt,
  createSignupsExcel,
  createSignupsTxt,
  createStatisticsExcel,
  createTemplateExcel,
  parseExcelFile,
  type ActionExport,
} from "@/lib/excel";
import { BERLIN_MITTE, LEIPZIG } from "../chapter-fixtures";

const ACTION = {
  title: "Infostand am Markt",
  description: null,
  date: new Date("2026-04-15T00:00:00Z"),
  startTime: "10:00",
  endTime: "13:00",
  address: "Markt 1",
  district: { number: 1, name: "Mitte" },
  category: "FLYERING",
  teams: "Team Ost",
  status: "CHANGED",
  signups: 2,
  maxParticipants: null,
  contactName: "Erna",
} satisfies ActionExport;

const PERSON = { firstName: "Mia", lastName: "Muster", email: "mia@example.org", phone: "030 1", signalName: null };

async function sheets(buffer: Buffer): Promise<Record<string, unknown[][]>> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(new Uint8Array(buffer).buffer as unknown as ExcelJS.Buffer);
  return Object.fromEntries(
    workbook.worksheets.map((sheet) => [sheet.name, sheet.getSheetValues().slice(1).map((row) => (row as unknown[]).slice(1))])
  );
}

describe("the address of a download", () => {
  it.each([
    ["en", "/api/x", "/api/x?locale=en"],
    ["en", "/api/x?format=txt", "/api/x?format=txt&locale=en"],
    ["de", "/api/x?format=txt", "/api/x?format=txt"],
  ] as const)("%s: %s → %s, and the route reads it", (locale, path, expected) => {
    expect(downloadPath(locale, path)).toBe(expected);
    expect(downloadLocale(`http://localhost${expected}`)).toBe(locale);
  });

  it("another language is not taken over", () => {
    expect(downloadLocale("http://localhost/api/x?locale=fr")).toBe("de");
  });
});

describe("English exports", () => {
  it("actions", async () => {
    expect(await sheets(await createActionsExcel("en", BERLIN_MITTE, [ACTION, { ...ACTION, district: null }]))).toEqual({
      Actions: [
        ["Title", "Description", "Date", "Start time", "End time", "Address", "Electoral district", "Category", "Teams", "Status", "Signups", "Max. participants"],
        ["Infostand am Markt", "", "2026-04-15", "10:00", "13:00", "Markt 1", "1: Mitte", "Handing out flyers", "Team Ost", "CHANGED", 2, ""],
        ["Infostand am Markt", "", "2026-04-15", "10:00", "13:00", "Markt 1", "All electoral districts", "Handing out flyers", "Team Ost", "CHANGED", 2, ""],
      ],
    });
  });

  it("signups", async () => {
    const { Signups: rows } = await sheets(await createSignupsExcel("en", [{ ...PERSON, action: ACTION }]));
    expect(rows[0]).toEqual(["First name", "Last name", "Email", "Phone", "Signal", "Action", "Date", "Place", "Signal info"]);
    expect(rows[1].slice(6)).toEqual(["2026-04-15", "Markt 1", "📆 2026-04-15 (Wed): 10:00-13:00 📄 Infostand am Markt 📍Markt 1 👋 with Erna"]);
  });

  it("Signal texts", () => {
    expect(createActionsTxt("en", [ACTION])).toBe("📆 2026-04-15 (Wed): 10:00-13:00 📄 Infostand am Markt 📍Markt 1 👋 with Erna");
    expect(createActionsTxt("de", [ACTION])).toBe("📆 15.04.2026 (Mi.): 10:00-13:00 Uhr 📄 Infostand am Markt 📍Markt 1 👋 mit Erna");
    expect(createSignupsTxt("en", [PERSON])).toBe("Mia Muster – Phone: 030 1");
  });

  it.each([
    [BERLIN_MITTE, "Signups by electoral district", ["No.", "Electoral district", "Signups"], [undefined, "All electoral districts", 3]],
    [LEIPZIG, "Signups by city district", ["City district", "Signups"], ["All city districts", 3]],
  ])("statistics of $shortName", async (chapter, name, header, all) => {
    const book = await sheets(
      await createStatisticsExcel("en", chapter, {
        ...{ totalActions: 1, totalSignupsOverall: 3, upcomingActions: 1, pastActions: 0, cancelledActions: 0 },
        signupsByDistrict: [{ district: null, number: null, count: 3 }],
        ...{ infoStandsByTeam: [], signupsByTeam: [], byCalendarWeek: [] },
      })
    );
    expect(Object.keys(book)).toEqual(["Summary", name, "By team", "By calendar week"]);
    expect(book[name][0]).toEqual(header);
    // toEqual counts a hole in the row as undefined
    expect(book[name][1].map((value) => value ?? undefined)).toEqual(all);
  });

  it("calendar entry and Google link", () => {
    const action = { ...ACTION, id: "a1", legacyId: null, title: "🌻" };
    const ics = icsFile(BERLIN_MITTE, "en", action, { name: "Erna", email: "erna@example.org", phone: "030" }).replace(/\r\n /g, "");
    expect(ics).toContain("Contact person: Erna · erna@example.org · 030");
    expect(ics).toContain("DESCRIPTION:Tomorrow: 🌻");
    expect(ics).not.toMatch(/Ansprechperson|Morgen|Wenn/);
    expect(icsFileName("en", action)).toBe("2026-04-15-action.ics");
    expect(new URL(googleCalendarUrl("en", action)).searchParams.get("details")).toMatch(/^If anything about the action changes/);
  });
});

describe("the import reads every language", () => {
  const CHAPTERS = [BERLIN_MITTE, LEIPZIG];
  const districts = [{ number: 1, name: "Mitte" }];

  it.each(LOCALES.flatMap((locale) => CHAPTERS.map((chapter) => ({ locale, chapter, name: chapter.shortName }))))(
    "the template in $locale of $name",
    async ({ locale, chapter }) => {
      const template = await createTemplateExcel(locale, chapter, districts);
      const [row] = await parseExcelFile(new Uint8Array(template).buffer);
      expect(row).toMatchObject({ startTime: "10:00", endTime: "13:00", category: "INFO_STAND", contactEmail: "max@example.com", contactPhone: "030 1234567", maxParticipants: null, teams: [] });
      expect(row.title && row.address && row.contactName).toBeTruthy();
      expect(convertDateToISO(row.date)).toBe("2026-04-15");
      expect(findDistrict(row.district, districts)).toBe(districts[0]);
    }
  );

  it.each(LOCALES)("an exported file in %s", async (locale) => {
    const file = await createActionsExcel(locale, BERLIN_MITTE, [ACTION, { ...ACTION, district: null }]);
    const rows = await parseExcelFile(new Uint8Array(file).buffer);
    expect(rows.map((row) => convertDateToISO(row.date))).toEqual(["2026-04-15", "2026-04-15"]);
    expect(rows[0]).toMatchObject({ title: ACTION.title, category: "FLYERING", teams: ["Team Ost"] });
    expect(findDistrict(rows[0].district, districts)).toBe(districts[0]);
    expect(isAllDistricts(rows[1].district)).toBe(true);
  });

  it.each(LOCALES)("the names of all categories in %s", (locale) => {
    const names = MESSAGES[locale].enums.category;
    expect(CATEGORY_VALUES.map((value) => parseCategory(names[value]))).toEqual(CATEGORY_VALUES);
  });
});
