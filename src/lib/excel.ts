import ExcelJS from "exceljs";
import { parseCategory } from "@/lib/categories";
import type { DistrictStyle } from "@/lib/chapter";
import { ALL_DISTRICT_WORDS } from "@/lib/district-match";
import { districtWords } from "@/lib/labels";
import { FALLBACK_LOCALE } from "@/i18n/locales";
import { translator } from "@/i18n/messages";
import { DESCRIPTION_MAX } from "@/lib/description";
import type { ActionStatus } from "@prisma/client";

function categoryEmoji(category?: string): string {
  switch (category) {
    case "Haustür":
      return "🚪";
    case "Flyern":
      return "📄";
    case "Infostand":
      return "📢";
    case "Plakatieren":
      return "🪧";
    case "Diskussion":
      return "🎤";
    case "Sonstiges":
    default:
      return "▶️";
  }
}

// One entry per line: collapse line breaks and other whitespace in
// values (older records may still contain them), so no one can add lines.
const singleLine = (s: string | null | undefined) => (s ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim();

export function formatSignalInfo(
  dateWithWeekday: string,
  startTime: string,
  endTime: string,
  title: string,
  address: string,
  contactName: string,
  category?: string
): string {
  const emoji = categoryEmoji(category);
  return `📆 ${dateWithWeekday}: ${startTime}-${endTime} Uhr ${emoji} ${singleLine(title)} 📍${singleLine(address)} 👋 mit ${singleLine(contactName)}`;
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
export const TEAMS_COLUMN = "Teams";

export function splitTeamNames(value: unknown): string[] {
  return String(value ?? "")
    .split(/[,;]/)
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}

const COLUMN_MAP: Record<string, keyof ExcelRow> = {
  "Titel": "title",
  "Beschreibung": "description",
  "Datum": "date",
  "Startzeit": "startTime",
  "Endzeit": "endTime",
  "Adresse": "address",
  // Every word stays valid, so templates from before a changed setting can be imported
  ...Object.fromEntries(ALL_DISTRICT_WORDS.map(({ singular }) => [singular, "district" as const])),
  "Kategorie": "category",
  "Ansprechperson Name": "contactName",
  "Ansprechperson E-Mail": "contactEmail",
  "Ansprechperson Telefon": "contactPhone",
  "Max. Teilnehmer": "maxParticipants",
  [TEAMS_COLUMN]: "teams",
  "Team": "teams",
};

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
      const key = COLUMN_MAP[header];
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
        // Translate German labels ("Haustür", "Infostand") into enum values.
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
  actionTitle: string;
  actionDate: string;
  actionLocation: string;
  actionDateWithWeekday: string;
  actionStartTime: string;
  actionEndTime: string;
  actionContactName: string;
}

export async function createSignupsExcel(signups: SignupExport[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Anmeldungen");

  sheet.columns = [
    { header: "Vorname", key: "firstName", width: 15 },
    { header: "Nachname", key: "lastName", width: 15 },
    { header: "E-Mail", key: "email", width: 30 },
    { header: "Telefon", key: "phone", width: 20 },
    { header: "Signal", key: "signal", width: 20 },
    { header: "Aktion", key: "action", width: 30 },
    { header: "Datum", key: "date", width: 12 },
    { header: "Ort", key: "location", width: 40 },
    { header: "Signal-Info", key: "signalInfo", width: 70 },
  ];

  for (const a of signups) {
    sheet.addRow({
      firstName: a.firstName,
      lastName: a.lastName,
      email: a.email,
      phone: a.phone || "",
      signal: a.signalName || "",
      action: a.actionTitle,
      date: a.actionDate,
      location: a.actionLocation,
      signalInfo: formatSignalInfo(a.actionDateWithWeekday, a.actionStartTime, a.actionEndTime, a.actionTitle, a.actionLocation, a.actionContactName),
    });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}


export function createSignupsTxt(signups: SignupExport[]): string {
  return signups
    .map((a) => {
      const contact = a.signalName
        ? `Signal: ${singleLine(a.signalName)}`
        : a.phone
        ? `Tel: ${singleLine(a.phone)}`
        : "";
      return `${singleLine(a.firstName)} ${singleLine(a.lastName)}${contact ? ` – ${contact}` : ""}`;
    })
    .join("\n");
}

export interface ActionExport {
  title: string;
  description: string | null;
  date: string;
  dateWithWeekday: string;
  startTime: string;
  endTime: string;
  address: string;
  district: string;
  category: string;
  teams: string;
  status: ActionStatus;
  signups: number;
  maxParticipants?: number | null;
  contactName: string;
}

// The export shows the status as it always has: German, upper case
const STATUS_LABELS: Record<ActionStatus, string> = {
  ACTIVE: "AKTIV",
  CANCELLED: "ABGESAGT",
  CHANGED: "GEAENDERT",
};

export async function createActionsExcel(chapter: DistrictStyle, actions: ActionExport[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Aktionen");

  sheet.columns = [
    { header: "Titel", key: "title", width: 30 },
    { header: "Beschreibung", key: "description", width: 40 },
    { header: "Datum", key: "date", width: 12 },
    { header: "Startzeit", key: "startTime", width: 10 },
    { header: "Endzeit", key: "endTime", width: 10 },
    { header: "Adresse", key: "address", width: 40 },
    { header: districtWords(translator(FALLBACK_LOCALE), chapter).singular, key: "district", width: 25 },
    { header: "Kategorie", key: "category", width: 12 },
    { header: "Teams", key: "teams", width: 30 },
    { header: "Status", key: "status", width: 12 },
    { header: "Anmeldungen", key: "signups", width: 14 },
    { header: "Max. Teilnehmer", key: "maxParticipants", width: 15 },
  ];

  for (const a of actions) {
    sheet.addRow({
      title: a.title,
      description: a.description ?? "",
      date: a.date,
      startTime: a.startTime,
      endTime: a.endTime,
      address: a.address,
      district: a.district,
      category: a.category,
      teams: a.teams,
      status: STATUS_LABELS[a.status],
      signups: a.signups,
      maxParticipants: a.maxParticipants ?? "",
    });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function createActionsTxt(actions: ActionExport[]): string {
  return actions
    .map((a) => formatSignalInfo(a.dateWithWeekday, a.startTime, a.endTime, a.title, a.address, a.contactName, a.category))
    .join("\n");
}

export interface StatisticsExportData {
  totalActions: number;
  totalSignupsOverall: number;
  upcomingActions: number;
  pastActions: number;
  cancelledActions: number;
  signupsByDistrict: { district: string; number: number | null; count: number }[];
  infoStandsByTeam: { team: string; count: number }[];
  signupsByTeam: { team: string; count: number }[];
  byCalendarWeek: { week: number; year: number; infoStands: number; signups: number }[];
}

export async function createStatisticsExcel(chapter: DistrictStyle, data: StatisticsExportData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();

  // Sheet 1: summary ("Zusammenfassung")
  const summary = workbook.addWorksheet("Zusammenfassung");
  summary.columns = [
    { header: "Kennzahl", key: "metric", width: 30 },
    { header: "Wert", key: "value", width: 12 },
  ];
  summary.addRows([
    { metric: "Aktionen gesamt", value: data.totalActions },
    { metric: "Anmeldungen gesamt", value: data.totalSignupsOverall },
    { metric: "Bevorstehende Veranstaltungen", value: data.upcomingActions },
    { metric: "Vergangene Veranstaltungen", value: data.pastActions },
    { metric: "Abgesagte Veranstaltungen", value: data.cancelledActions },
  ]);

  // Sheet 2: signups by district
  // Excel allows at most 31 characters per sheet name
  const { singular } = districtWords(translator(FALLBACK_LOCALE), chapter);
  const districtSheet = workbook.addWorksheet(`Anmeldungen nach ${singular}`.slice(0, 31));
  districtSheet.columns = [
    ...(chapter.showDistrictNumbers ? [{ header: "Nr.", key: "number", width: 6 }] : []),
    { header: singular, key: "district", width: 30 },
    { header: "Anmeldungen", key: "signups", width: 14 },
  ];
  for (const dist of data.signupsByDistrict) {
    districtSheet.addRow({ number: dist.number, district: dist.district, signups: dist.count });
  }

  // Sheet 3: by team
  const teamSheet = workbook.addWorksheet("Nach Team");
  teamSheet.columns = [
    { header: "Team", key: "team", width: 30 },
    { header: "Stände", key: "infoStands", width: 10 },
    { header: "Anmeldungen", key: "signups", width: 14 },
  ];
  const signupsTeamMap = new Map(data.signupsByTeam.map((t) => [t.team, t.count]));
  for (const t of data.infoStandsByTeam) {
    teamSheet.addRow({
      team: t.team,
      infoStands: t.count,
      signups: signupsTeamMap.get(t.team) ?? 0,
    });
  }

  // Sheet 4: by calendar week
  const weekSheet = workbook.addWorksheet("Nach Kalenderwoche");
  weekSheet.columns = [
    { header: "KW", key: "week", width: 6 },
    { header: "Jahr", key: "year", width: 8 },
    { header: "Stände", key: "infoStands", width: 10 },
    { header: "Anmeldungen", key: "signups", width: 14 },
  ];
  for (const week of data.byCalendarWeek) {
    weekSheet.addRow({ week: week.week, year: week.year, infoStands: week.infoStands, signups: week.signups });
  }

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** `districts` in their order: the example row uses the first one */
export async function createTemplateExcel(chapter: DistrictStyle, districts: { name: string }[]): Promise<Buffer> {
  const { showDistrictNumbers } = chapter;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Aktionen");

  sheet.columns = [
    { header: "Titel", key: "title", width: 30 },
    { header: "Beschreibung", key: "description", width: 40 },
    { header: "Datum", key: "date", width: 12 },
    { header: "Startzeit", key: "startTime", width: 10 },
    { header: "Endzeit", key: "endTime", width: 10 },
    { header: "Adresse", key: "address", width: 40 },
    { header: districtWords(translator(FALLBACK_LOCALE), chapter).singular, key: "district", width: showDistrictNumbers ? 10 : 20 },
    { header: "Kategorie", key: "category", width: 12 },
    { header: "Ansprechperson Name", key: "contactName", width: 20 },
    { header: "Ansprechperson E-Mail", key: "contactEmail", width: 25 },
    { header: "Ansprechperson Telefon", key: "contactPhone", width: 20 },
    { header: "Max. Teilnehmer", key: "maxParticipants", width: 15 },
    { header: TEAMS_COLUMN, key: "teams", width: 30 },
  ];

  const exampleDistrict = districts.at(0);
  sheet.getCell(1, sheet.getColumn("district").number).note =
    (showDistrictNumbers
      ? `Nummer oder Name, z. B. „1“ oder „${exampleDistrict?.name ?? ""}“.`
      : `Name, z. B. ${districts.map((dist) => `„${dist.name}“`).join(", ")}.`) +
    ` Für Aktionen, die alle betreffen: „alle“.`;

  sheet.getCell(1, sheet.getColumn("description").number).note =
    `Optional: kurze Erklärung, was bei der Aktion passiert (höchstens ${DESCRIPTION_MAX} Zeichen). ` +
    "Wird öffentlich bei der Aktion angezeigt.";

  sheet.getCell(1, sheet.getColumn("teams").number).note =
    "Optional: Namen der Teams, mit Komma getrennt (z. B. „Team Flyern, Team Ost“). " +
    "Leer lassen = es gelten die Teams, die beim Hochladen ausgewählt sind.";

  sheet.getColumn("date").style = { numFmt: "DD.MM.YYYY" };
  sheet.getColumn("startTime").style = { numFmt: "HH:MM" };
  sheet.getColumn("endTime").style = { numFmt: "HH:MM" };

  sheet.addRow({
    title: "Infostand Alexanderplatz",
    description: "",
    date: new Date(2026, 3, 15),
    startTime: new Date(Date.UTC(1899, 11, 30, 10, 0)),
    endTime: new Date(Date.UTC(1899, 11, 30, 13, 0)),
    address: "Alexanderplatz 1, 10178 Berlin",
    district: showDistrictNumbers ? 1 : (exampleDistrict?.name ?? 1),
    category: "Infostand",
    contactName: "Max Mustermann",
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
