/**
 * Kalendereinträge für Aktionen: .ics-Datei (RFC 5545) und Link zu Google Kalender.
 *
 * Die Zeiten einer Aktion sind Berliner Ortszeit ("HH:MM" am Kalendertag
 * `datum`). In der Datei stehen sie in UTC, so zeigt jeder Kalender sie in
 * seiner eigenen Zeitzone richtig an, auch über die Zeitumstellung hinweg.
 */
import type { ActionStatus } from "@prisma/client";

const ZONE = "Europe/Berlin";

// Required in production (checked at startup in src/instrumentation.ts)
const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3200";

export interface CalendarAction {
  id: string;
  title: string;
  description?: string | null;
  date: Date | string;
  startTime: string;
  endTime: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  status?: ActionStatus;
  updatedAt?: Date | string;
}

/** Prisma select for the public calendar routes: what the action list shows, no contact details */
export const CALENDAR_SELECT = {
  id: true,
  title: true,
  description: true,
  date: true,
  startTime: true,
  endTime: true,
  address: true,
  latitude: true,
  longitude: true,
  status: true,
  updatedAt: true,
} as const;

export interface CalendarContact {
  name: string;
  email: string;
  phone: string;
}

/** Abstand der Berliner Zeit zu UTC in ms zum gegebenen Zeitpunkt. */
function berlinOffset(moment: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(moment));
  const value = (type: string) => Number(parts.find((t) => t.type === type)!.value);
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"));
  return asUtc - Math.floor(moment / 60_000) * 60_000;
}

/** Berliner Ortszeit (Tag "YYYY-MM-DD", Zeit "HH:MM") als Zeitpunkt. */
export function berlinToUtc(tag: string, time: string): Date {
  const [year, month, t] = tag.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const local = Date.UTC(year, month - 1, t, hour, minute);
  // Zweimal: der Abstand gilt für den UTC-Zeitpunkt, nicht für die Ortszeit
  const approximate = local - berlinOffset(local);
  return new Date(local - berlinOffset(approximate));
}

/** Kalendertag der Aktion, wie in hatBegonnen() (src/lib/aktion-zeit.ts). */
function calendarDay(date: Date | string): string {
  return new Date(date).toLocaleDateString("sv-SE", { timeZone: ZONE }); // YYYY-MM-DD
}

export function period(action: Pick<CalendarAction, "date" | "startTime" | "endTime">) {
  const tag = calendarDay(action.date);
  return { start: berlinToUtc(tag, action.startTime), end: berlinToUtc(tag, action.endTime) };
}

/** 20261210T090000Z */
function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Textwert maskieren (RFC 5545, 3.3.11). */
function text(value: string): string {
  return value
    .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** Zeilen über 75 Byte falten, ohne ein UTF-8-Zeichen zu teilen (RFC 5545, 3.1). */
function fold(row: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const characters of row) {
    const charBytes = encoder.encode(characters).length;
    if (bytes + charBytes > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
      limit = 74; // Folgezeilen beginnen mit einem Leerzeichen
    }
    current += characters;
    bytes += charBytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const CHANGE_NOTICE =
  "Wenn sich an der Aktion etwas ändert oder sie abgesagt wird, bekommst du eine E-Mail.";

function descriptionText(action: CalendarAction, contact?: CalendarContact): string {
  const paragraphs: string[] = [];
  if (action.description?.trim()) paragraphs.push(action.description.trim());
  if (contact) {
    paragraphs.push(`Ansprechperson: ${contact.name} · ${contact.email} · ${contact.phone}`);
  }
  paragraphs.push(CHANGE_NOTICE);
  return paragraphs.join("\n\n");
}

/**
 * .ics-Datei mit einer Aktion. Mit `kontakt` (nur in der E-Mail an die
 * angemeldete Person) stehen die Kontaktdaten der Ansprechperson in der
 * Beschreibung; die öffentliche Datei enthält nur, was auch die Aktionsliste zeigt.
 */
export function icsFile(action: CalendarAction, contact?: CalendarContact, now: Date = new Date()): string {
  const { start, end } = period(action);
  const host = new URL(baseUrl).hostname;
  const rows = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aktionskoordination//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    // Gleiche UID: ein zweiter Import ersetzt den Eintrag statt ihn zu verdoppeln
    `UID:${action.id}@${host}`,
    `DTSTAMP:${utcStamp(now)}`,
    ...(action.updatedAt ? [`LAST-MODIFIED:${utcStamp(new Date(action.updatedAt))}`] : []),
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${text(action.title)}`,
    `LOCATION:${text(action.address)}`,
    ...(action.latitude != null && action.longitude != null
      ? [`GEO:${action.latitude};${action.longitude}`]
      : []),
    `DESCRIPTION:${text(descriptionText(action, contact))}`,
    `STATUS:${action.status === "CANCELLED" ? "CANCELLED" : "CONFIRMED"}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${text(`Morgen: ${action.title}`)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return rows.map(fold).join("\r\n") + "\r\n";
}

/** Dateiname aus Datum und Titel, nur ASCII: 2026-12-10-infostand-am-markt.ics */
export function icsFileName(action: Pick<CalendarAction, "date" | "title">): string {
  const slug = action.title
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return `${calendarDay(action.date)}-${slug || "aktion"}.ics`;
}

// Lange Beschreibungen machen die URL zu lang für manche Browser und Server
const GOOGLE_DETAILS_MAX = 1500;

/** Link, der in Google Kalender einen neuen Termin mit den Angaben der Aktion öffnet. */
export function googleCalendarUrl(action: CalendarAction): string {
  const { start, end } = period(action);
  let details = descriptionText(action);
  if (details.length > GOOGLE_DETAILS_MAX) details = `${details.slice(0, GOOGLE_DETAILS_MAX - 1)}…`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: action.title,
    dates: `${utcStamp(start)}/${utcStamp(end)}`,
    location: action.address,
    details,
    ctz: ZONE,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
