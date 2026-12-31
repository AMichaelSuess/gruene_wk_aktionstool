/**
 * Golden masters of rendered pages.
 *
 * Records the accessibility tree of a page (every visible text, label, form
 * value and link target) and compares it with the stored copy in
 * e2e/golden/. A refactoring that must not change the UI has to leave every
 * copy unchanged: a field that comes back `undefined` from a renamed API
 * shows up as missing text.
 *
 * Values that change from run to run (dates relative to today, generated
 * IDs) are replaced with placeholders first, see `normalize`.
 *
 * After an intended UI change: `npx playwright test --project=golden -u`,
 * then review the diff of e2e/golden/.
 */
import type { Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { E2E_PORT } from "./env";
import { FIXED_IDS } from "./fixtures";
import { LOADING } from "./helpers";
import { expect } from "./test";

const WEEKDAYS = "Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag";
const WEEKDAYS_SHORT = "Mo|Di|Mi|Do|Fr|Sa|So";
const MONTHS = "Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember";
const MONTHS_SHORT = "Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Sept|Okt|Nov|Dez";

const ENGLISH_WEEKDAYS = "Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday";
const ENGLISH_MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const ENGLISH_SHORT = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec";

const REPLACEMENTS: [RegExp, string][] = [
  // Every working copy has its own port, the stored copies have the default one
  [new RegExp(`\\blocalhost:${E2E_PORT}\\b`, "g"), "localhost:3300"],
  // Fixed IDs of the fixtures, then generated ones, e.g. in link targets
  ...Object.entries(FIXED_IDS).map(([id, name]): [RegExp, string] => [new RegExp(id, "g"), name]),
  [/\b[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g, "<ID>"],
  // ISO dates and timestamps, e.g. in date inputs and links
  [/\b\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?\b/g, "<DATE>"],
  // 05.01.2027, 5.1.27, 05.01.
  [/\b\d{1,2}\.\d{1,2}\.(\d{4}|\d{2}\b)?/g, "<DATE>"],
  // "5. Januar 2027", "5. Jan. 2027", "5. Jan"
  [new RegExp(`\\b\\d{1,2}\\. ?(${MONTHS}|(${MONTHS_SHORT})\\.?)( \\d{4})?`, "g"), "<DATE>"],
  // "Januar 2027" (month headings)
  [new RegExp(`\\b(${MONTHS}) \\d{4}\\b`, "g"), "<MONTH>"],
  [new RegExp(`\\b(${WEEKDAYS})\\b`, "g"), "<WEEKDAY>"],
  [new RegExp(`\\b(${WEEKDAYS_SHORT})(?=[.,] )`, "g"), "<WEEKDAY>"],
  // "5 January 2027", "5 Jan", "January 2027"
  [new RegExp(`\\b\\d{1,2} (${ENGLISH_MONTHS}|${ENGLISH_SHORT})\\b( \\d{4})?`, "g"), "<DATE>"],
  [new RegExp(`\\b(${ENGLISH_MONTHS}) \\d{4}\\b`, "g"), "<MONTH>"],
  [new RegExp(`\\b(${ENGLISH_WEEKDAYS})\\b`, "g"), "<WEEKDAY>"],
  [/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?=[.,]? |\))/g, "<WEEKDAY>"],
  // Calendar weeks in the statistics
  [/\bWeek \d{1,2}\b/g, "Week <WEEK>"],
  [/\bKW \d{1,2}\b/g, "KW <WEEK>"],
  // iCalendar and Google Calendar timestamps: 20270105T090000Z
  [/\b\d{8}T\d{6}Z?\b/g, "<DATETIME>"],
  // Compact dates, e.g. in download file names: 20270105
  [/(?<![\d])20\d{6}(?![\d])/g, "<DATE>"],
];

/** Replaces values that differ between runs with placeholders. */
export function normalize(snapshot: string): string {
  return REPLACEMENTS.reduce((text, [pattern, placeholder]) => text.replace(pattern, placeholder), snapshot);
}

const goldenFile = (path: string, file: string) => (/^\/en(?![^/?#])|[?&]locale=en\b/.test(path) ? ["en", file] : [file]);

/**
 * Opens `path`, waits until its data is loaded and compares it with e2e/golden/<name>.yml,
 * in the language of the path ("/en/…": e2e/golden/en/<name>.yml).
 * `prepare` brings the page into the state to record, e.g. opens a dialog.
 */
export async function expectGoldenPage(page: Page, path: string, name: string, prepare?: (page: Page) => Promise<void>) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await prepare?.(page);
  // Every page shows it until its fetches are done
  await expect(page.getByText(LOADING)).toHaveCount(0);
  const snapshot = await page.locator("body").ariaSnapshot();
  expect(normalize(snapshot)).toMatchSnapshot(goldenFile(path, `${name}.yml`));
}

/**
 * Downloads `path` with the page's session and compares status, file name,
 * type and content with e2e/golden/<name>.txt. Excel files are stored as
 * text: every sheet with its cell values and dropdown lists.
 */
export async function expectGoldenDownload(page: Page, path: string, name: string) {
  const response = await page.request.get(path, { maxRedirects: 0 });
  const headers = response.headers();
  const type = headers["content-type"] ?? "";
  const lines = [
    `GET ${path}`,
    `status: ${response.status()}`,
    `content-type: ${type}`,
    `content-disposition: ${headers["content-disposition"] ?? ""}`,
  ];
  if (headers.location) lines.push(`location: ${decodeURIComponent(headers.location)}`);
  lines.push("");
  if (type.includes("spreadsheetml")) lines.push(await xlsxAsText(await response.body()));
  else if (!headers.location) lines.push(await response.text());
  // Calendar files end lines with CRLF: made visible, so Git's line ending
  // conversion can't change the stored copy
  expect(normalize(lines.join("\n")).replaceAll("\r", "<CR>")).toMatchSnapshot(goldenFile(path, `${name}.txt`));
}

async function xlsxAsText(content: Buffer): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(content as unknown as ExcelJS.Buffer);
  const lines: string[] = [];
  workbook.eachSheet((sheet) => {
    lines.push(`## Sheet "${sheet.name}"`);
    let header: string[] = [];
    sheet.eachRow((row, rowNumber) => {
      let values = (row.values as ExcelJS.CellValue[]).slice(1).map(cellAsText);
      if (rowNumber === 1) header = values;
      // Calendar week and its year move with the E2E dates
      else values = values.map((value, i) => (WEEK_COLUMNS[header[i]] && value ? WEEK_COLUMNS[header[i]] : value));
      lines.push(`${rowNumber}: ${values.join(" | ")}`);
    });
    // Dropdown lists (e.g. categories in the import template)
    const validations = (sheet as unknown as { dataValidations: { model: Record<string, unknown> } })
      .dataValidations.model;
    for (const [range, rule] of Object.entries(validations).sort(([a], [b]) => a.localeCompare(b))) {
      lines.push(`validation ${range}: ${JSON.stringify(rule)}`);
    }
    lines.push("");
  });
  return lines.join("\n");
}

const WEEK_COLUMNS: Record<string, string> = { "KW": "<WEEK>", "Jahr": "<YEAR>", "Week": "<WEEK>", "Year": "<YEAR>" };

function cellAsText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    // Excel stores a time of day as a date on 1899-12-30
    if (value.getUTCFullYear() < 1900) return value.toISOString().slice(11, 16);
    return value.toISOString();
  }
  if (typeof value !== "object") return String(value);
  if ("richText" in value) return value.richText.map((part) => part.text).join("");
  if ("hyperlink" in value) return `${String(value.text)} <${value.hyperlink}>`;
  if ("formula" in value) return `=${value.formula} → ${String(value.result)}`;
  return JSON.stringify(value);
}
