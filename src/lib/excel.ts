import ExcelJS from "exceljs";
import { parseCategory } from "@/lib/categories";
import type { DistrictStyle } from "@/lib/chapter";
import { ALL_DISTRICT_WORDS } from "@/lib/district-match";
import { districtWords, labels } from "@/lib/labels";
import type { Locale } from "@/i18n/locales";
import { MESSAGES, translator, type Translate } from "@/i18n/messages";
import { DESCRIPTION_MAX } from "@/lib/description";
import type { ActionCategory, ActionStatus } from "@prisma/client";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { enGB } from "date-fns/locale/en-GB";

/**
 * Dates as the exports write them. English ones start with the year: the
 * import reads that too, and nobody can take the month for the day. date-fns
 * and not formatDate(), because Intl shortens the German weekday differently.
 */
const DATE_FORMATS = {
  de: { date: "dd.MM.yyyy", shortDate: "dd.MM.yy", excel: "DD.MM.YYYY", language: de },
  en: { date: "yyyy-MM-dd", shortDate: "yyyy-MM-dd", excel: "YYYY-MM-DD", language: enGB },
} as const satisfies Record<Locale, object>;

const CATEGORY_EMOJI: Record<ActionCategory, string> = {
  CANVASSING: "🚪",
  FLYERING: "📄",
  INFO_STAND: "📢",
  POSTERING: "🪧",
  DISCUSSION: "🎤",
  OTHER: "▶️",
};

// One entry per line: collapse line breaks and other whitespace in
// values (older records may still contain them), so no one can add lines.
const singleLine = (s: string | null | undefined) => (s ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim();

interface SignalInfo {
  date: Date;
  startTime: string;
  endTime: string;
  title: string;
  address: string;
  contactName: string;
  category?: ActionCategory;
}

/** One line about an action, to paste into a Signal group */
export function formatSignalInfo(locale: Locale, action: SignalInfo, dateStyle: "date" | "shortDate" = "date"): string {
  const { language, ...formats } = DATE_FORMATS[locale];
  return translator(locale)("signalText.action", {
    date: format(action.date, `${formats[dateStyle]} (EEE)`, { locale: language }),
    start: action.startTime,
    end: action.endTime,
    emoji: CATEGORY_EMOJI[action.category ?? "OTHER"],
    title: singleLine(action.title),
    address: singleLine(action.address),
    contact: singleLine(action.contactName),
  });
}

interface ExcelRow {
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  address: string;
  // Number or name, matched to a district in the upload route
  district: number | string;
  category: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  maxParticipants?: number | null;
  teams?: string[];
}

// Column "Teams": several team names separated by comma or semicolon
export function splitTeamNames(value: unknown): string[] {
  return String(value ?? "")
    .split(/[,;]/)
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}

// The headers of the template in every language, whatever the page is in
const COLUMN_MAP = new Map<string, keyof ExcelRow>([
  ...Object.values(MESSAGES).flatMap(({ excel }) =>
    (Object.keys(excel.columns) as (keyof typeof excel.columns)[]).map((key) => [excel.columns[key], key] as const)
  ),
  // Every word stays valid, so templates from before a changed setting can be imported
  ...ALL_DISTRICT_WORDS.map(({ singular }) => [singular, "district"] as const),
  ["Team", "teams"],
]);

function formatDate(value: ExcelJS.CellValue): string {
  if (value instanceof Date) {
    const d = String(value.getDate()).padStart(2, "0");
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const y = value.getFullYear();
    return `${d}.${m}.${y}`;
  }
  return String(value ?? "").trim();
}

function formatTime(value: ExcelJS.CellValue): string {
  if (value instanceof Date) {
    const h = String(value.getUTCHours()).padStart(2, "0");
    const min = String(value.getUTCMinutes()).padStart(2, "0");
    return `${h}:${min}`;
  }
  return String(value ?? "").trim();
}

export function convertDateToISO(date: string): string {
  // DD.MM.YYYY → YYYY-MM-DD
  const match = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return date; // already ISO or unknown format
}

export async function parseExcelFile(buffer: ArrayBuffer): Promise<ExcelRow[]> {
  const workbook = new ExcelJS.Workbook();
  // ExcelJS declares its own Buffer type, which the Node Buffer does not match
  await workbook.xlsx.load(Buffer.from(buffer) as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];

  const headers: string[] = [];
  sheet.getRow(1).eachCell((cell: ExcelJS.Cell) => {
    headers.push(String(cell.value ?? "").trim());
  });

  const rows: ExcelRow[] = [];
  sheet.eachRow((row: ExcelJS.Row, rowNumber: number) => {
    if (rowNumber === 1) return;
    const partial: Partial<ExcelRow> = {};

    row.eachCell({ includeEmpty: true }, (cell: ExcelJS.Cell, colNumber: number) => {
      const header = headers[colNumber - 1];
      const key = COLUMN_MAP.get(header);
      if (!key) return;

      const value = cell.value;
      if (key === "date") {
        partial.date = formatDate(value);
      } else if (key === "startTime" || key === "endTime") {
        partial[key] = formatTime(value);
      } else if (key === "district") {
        const text = String(value ?? "").trim();
        partial.district = typeof value === "number" ? value : /^\d+$/.test(text) ? Number(text) : text;
      } else if (key === "category") {
        // Translate labels ("Haustür", "Info stand") into enum values.
        // Pass unknown values through as they are, so Zod produces an
        // understandable error message for the preview.
        partial.category = parseCategory(value) ?? String(value ?? "").trim();
      } else if (key === "teams") {
        partial.teams = splitTeamNames(value);
      } else if (key === "maxParticipants") {
        const num = parseInt(String(value ?? ""), 10);
        partial.maxParticipants = isNaN(num) ? null : num;
      } else {
        let strVal: string;
        if (
          value !== null &&
          typeof value === "object" &&
          "text" in value &&
          "hyperlink" in value
        ) {
          // ExcelJS CellHyperlinkValue: Excel creates mailto links for email addresses
          const hyperlink = String((value as { hyperlink: string }).hyperlink);
          strVal = hyperlink.startsWith("mailto:")
            ? hyperlink.slice("mailto:".length)
            : String((value as { text: string }).text);
        } else if (value !== null && typeof value === "object" && "richText" in value) {
          // Partly formatted text (e.g. a bold word in the description)
          strVal = (value as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("");
        } else {
          strVal = String(value ?? "");
        }
        (partial as Record<string, unknown>)[key] = strVal.trim();
      }
    });

    rows.push(partial as ExcelRow);
  });

  return rows;
}

interface SignupExport {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  signalName?: string | null;
  action: Omit<SignalInfo, "category">;
}

export async function createSignupsExcel(locale: Locale, signups: SignupExport[]): Promise<Buffer> {
  const t = translator(locale);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(t("excel.signups"));

  sheet.columns = [
    { header: t("excel.signupColumns.firstName"), key: "firstName", width: 15 },
    { header: t("excel.signupColumns.lastName"), key: "lastName", width: 15 },
    { header: t("excel.signupColumns.email"), key: "email", width: 30 },
    { header: t("excel.signupColumns.phone"), key: "phone", width: 20 },
    { header: "Signal", key: "signal", width: 20 },
    { header: t("excel.signupColumns.action"), key: "action", width: 30 },
    { header: t("excel.columns.date"), key: "date", width: 12 },
    { header: t("excel.signupColumns.location"), key: "location", width: 40 },
    { header: t("excel.signupColumns.signalInfo"), key: "signalInfo", width: 70 },
  ];

  for (const a of signups) {
    sheet.addRow({
      firstName: a.firstName,
      lastName: a.lastName,
      email: a.email,
      phone: a.phone || "",
      signal: a.signalName || "",
      action: a.action.title,
      date: format(a.action.date, DATE_FORMATS[locale].date),
      location: a.action.address,
      signalInfo: formatSignalInfo(locale, a.action, "shortDate"),
    });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function createSignupsTxt(locale: Locale, signups: Omit<SignupExport, "action">[]): string {
  const t = translator(locale);
  return signups
    .map((a) => {
      const contact = a.signalName
        ? t("signalText.signal", { name: singleLine(a.signalName) })
        : a.phone
        ? t("signalText.phone", { phone: singleLine(a.phone) })
        : "";
      return `${singleLine(a.firstName)} ${singleLine(a.lastName)}${contact ? ` – ${contact}` : ""}`;
    })
    .join("\n");
}

export interface ActionExport {
  title: string;
  description: string | null;
  date: Date;
  startTime: string;
  endTime: string;
  address: string;
  district: { number: number; name: string } | null;
  category: ActionCategory;
  teams: string;
  status: ActionStatus;
  signups: number;
  maxParticipants?: number | null;
  contactName: string;
}

/** The columns that the export of the actions and the import template have in common */
function actionColumns(t: Translate, chapter: DistrictStyle, districtWidth: number) {
  return [
    { header: t("excel.columns.title"), key: "title", width: 30 },
    { header: t("excel.columns.description"), key: "description", width: 40 },
    { header: t("excel.columns.date"), key: "date", width: 12 },
    { header: t("excel.columns.startTime"), key: "startTime", width: 10 },
    { header: t("excel.columns.endTime"), key: "endTime", width: 10 },
    { header: t("excel.columns.address"), key: "address", width: 40 },
    { header: districtWords(t, chapter).singular, key: "district", width: districtWidth },
    { header: t("excel.columns.category"), key: "category", width: 12 },
  ];
}

export async function createActionsExcel(locale: Locale, chapter: DistrictStyle, actions: ActionExport[]): Promise<Buffer> {
  const t = translator(locale);
  const { formatDistrict, categoryLabel } = labels(t, chapter);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(t("excel.actions"));

  sheet.columns = [
    ...actionColumns(t, chapter, 25),
    { header: t("excel.columns.teams"), key: "teams", width: 30 },
    { header: t("excel.status"), key: "status", width: 12 },
    { header: t("excel.signups"), key: "signups", width: 14 },
    { header: t("excel.columns.maxParticipants"), key: "maxParticipants", width: 15 },
  ];

  for (const a of actions) {
    sheet.addRow({
      title: a.title,
      description: a.description ?? "",
      date: format(a.date, DATE_FORMATS[locale].date),
      startTime: a.startTime,
      endTime: a.endTime,
      address: a.address,
      district: formatDistrict(a.district),
      category: categoryLabel(a.category),
      teams: a.teams,
      status: t(`excel.statusNames.${a.status}`),
      signups: a.signups,
      maxParticipants: a.maxParticipants ?? "",
    });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function createActionsTxt(locale: Locale, actions: SignalInfo[]): string {
  return actions.map((a) => formatSignalInfo(locale, a)).join("\n");
}

export interface StatisticsExportData {
  totalActions: number;
  totalSignupsOverall: number;
  upcomingActions: number;
  pastActions: number;
  cancelledActions: number;
  /** null = the actions for all districts */
  signupsByDistrict: { district: string | null; number: number | null; count: number }[];
  infoStandsByTeam: { team: string; count: number }[];
  signupsByTeam: { team: string; count: number }[];
  byCalendarWeek: { week: number; year: number; infoStands: number; signups: number }[];
}

export async function createStatisticsExcel(locale: Locale, chapter: DistrictStyle, data: StatisticsExportData): Promise<Buffer> {
  const t = translator(locale);
  const workbook = new ExcelJS.Workbook();

  // Sheet 1: summary
  const summary = workbook.addWorksheet(t("excel.statistics.summary"));
  summary.columns = [
    { header: t("excel.statistics.metric"), key: "metric", width: 30 },
    { header: t("excel.statistics.value"), key: "value", width: 12 },
  ];
  summary.addRows([
    { metric: t("manage.statistics.totalActions"), value: data.totalActions },
    { metric: t("manage.statistics.totalSignups"), value: data.totalSignupsOverall },
    { metric: t("manage.statistics.upcoming"), value: data.upcomingActions },
    { metric: t("manage.statistics.past"), value: data.pastActions },
    { metric: t("manage.statistics.cancelled"), value: data.cancelledActions },
  ]);

  // Sheet 2: signups by district
  // Excel allows at most 31 characters per sheet name
  const { singular, all } = districtWords(t, chapter);
  const { districtType } = chapter;
  const districtSheet = workbook.addWorksheet(t("excel.statistics.byDistrict", { districtType }).slice(0, 31));
  districtSheet.columns = [
    ...(chapter.showDistrictNumbers ? [{ header: t("excel.statistics.number"), key: "number", width: 6 }] : []),
    { header: singular, key: "district", width: 30 },
    { header: t("excel.signups"), key: "signups", width: 14 },
  ];
  for (const dist of data.signupsByDistrict) {
    districtSheet.addRow({ number: dist.number, district: dist.district ?? all, signups: dist.count });
  }

  // Sheet 3: by team
  const teamSheet = workbook.addWorksheet(t("excel.statistics.byTeam"));
  teamSheet.columns = [
    { header: t("excel.statistics.team"), key: "team", width: 30 },
    { header: t("excel.statistics.infoStands"), key: "infoStands", width: 10 },
    { header: t("excel.signups"), key: "signups", width: 14 },
  ];
  const signupsTeamMap = new Map(data.signupsByTeam.map(({ team, count }) => [team, count]));
  for (const { team, count } of data.infoStandsByTeam) {
    teamSheet.addRow({ team, infoStands: count, signups: signupsTeamMap.get(team) ?? 0 });
  }

  // Sheet 4: by calendar week
  const weekSheet = workbook.addWorksheet(t("excel.statistics.byWeek"));
  weekSheet.columns = [
    { header: t("excel.statistics.week"), key: "week", width: 6 },
    { header: t("excel.statistics.year"), key: "year", width: 8 },
    { header: t("excel.statistics.infoStands"), key: "infoStands", width: 10 },
    { header: t("excel.signups"), key: "signups", width: 14 },
  ];
  for (const week of data.byCalendarWeek) {
    weekSheet.addRow({ week: week.week, year: week.year, infoStands: week.infoStands, signups: week.signups });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** `districts` in their order: the example row uses the first one */
export async function createTemplateExcel(locale: Locale, chapter: DistrictStyle, districts: { name: string }[]): Promise<Buffer> {
  const t = translator(locale);
  const { showDistrictNumbers } = chapter;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(t("excel.actions"));

  sheet.columns = [
    ...actionColumns(t, chapter, showDistrictNumbers ? 10 : 20),
    { header: t("excel.columns.contactName"), key: "contactName", width: 20 },
    { header: t("excel.columns.contactEmail"), key: "contactEmail", width: 25 },
    { header: t("excel.columns.contactPhone"), key: "contactPhone", width: 20 },
    { header: t("excel.columns.maxParticipants"), key: "maxParticipants", width: 15 },
    { header: t("excel.columns.teams"), key: "teams", width: 30 },
  ];

  const exampleDistrict = districts.at(0);
  const names = districts.map(({ name }) => t("excel.template.quoted", { name })).join(", ");
  sheet.getCell(1, sheet.getColumn("district").number).note = showDistrictNumbers
    ? t("excel.template.numberNote", { name: exampleDistrict?.name ?? "" })
    : t("excel.template.nameNote", { names });
  sheet.getCell(1, sheet.getColumn("description").number).note = t("excel.template.descriptionNote", { max: DESCRIPTION_MAX });
  sheet.getCell(1, sheet.getColumn("teams").number).note = t("excel.template.teamsNote");

  sheet.getColumn("date").style = { numFmt: DATE_FORMATS[locale].excel };
  sheet.getColumn("startTime").style = { numFmt: "HH:MM" };
  sheet.getColumn("endTime").style = { numFmt: "HH:MM" };

  sheet.addRow({
    title: t("excel.template.title"),
    description: "",
    date: new Date(2026, 3, 15),
    startTime: new Date(Date.UTC(1899, 11, 30, 10, 0)),
    endTime: new Date(Date.UTC(1899, 11, 30, 13, 0)),
    address: "Alexanderplatz 1, 10178 Berlin",
    district: showDistrictNumbers ? 1 : (exampleDistrict?.name ?? 1),
    category: t("enums.category.INFO_STAND"),
    contactName: t("excel.template.contactName"),
    contactEmail: "max@example.com",
    contactPhone: "030 1234567",
    maxParticipants: "",
    teams: "",
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/**
 * Total uncompressed size declared in an .xlsx (zip) central directory, or
 * null if the buffer is not a readable zip. Lets the upload reject a zip
 * bomb before ExcelJS inflates the whole workbook in memory. ZIP64 entries
 * (sizes >= 4 GB) are reported as Infinity.
 */
export function xlsxUncompressedSize(buffer: ArrayBuffer): number | null {
  const view = new DataView(buffer);
  const len = buffer.byteLength;
  if (len < 22) return null;

  // End of central directory record: last 22 bytes plus an optional comment
  let eocd = -1;
  for (let i = len - 22; i >= Math.max(0, len - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;

  const entries = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  let total = 0;

  for (let n = 0; n < entries; n++) {
    if (offset + 46 > len || view.getUint32(offset, true) !== 0x02014b50) return null;
    const size = view.getUint32(offset + 24, true);
    if (size === 0xffffffff) return Infinity;
    total += size;
    offset +=
      46 +
      view.getUint16(offset + 28, true) +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
  }
  return total;
}
