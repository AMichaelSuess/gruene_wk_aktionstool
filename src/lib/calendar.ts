/**
 * Calendar entries for actions: .ics file (RFC 5545) and link to Google Calendar.
 *
 * The times of an action are Berlin local time ("HH:MM" on the calendar day
 * `date`). The file has them in UTC, so every calendar shows them correctly in
 * its own time zone, also across the daylight saving time change.
 */
import type { ActionStatus } from "@prisma/client";
import type { ChapterInfo } from "@/lib/chapter";
import { TIME_ZONE, type Locale } from "@/i18n/locales";
import { translator, type Translate } from "@/i18n/messages";

export interface CalendarAction {
  id: string;
  /** The ID the entry has in calendars since before the UUIDs */
  legacyId: string | null;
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
  legacyId: true,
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

/** Offset of Berlin time from UTC in ms at the given point in time. */
function berlinOffset(moment: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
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

/** Berlin local time (day "YYYY-MM-DD", time "HH:MM") as a point in time. */
export function berlinToUtc(tag: string, time: string): Date {
  const [year, month, t] = tag.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const local = Date.UTC(year, month - 1, t, hour, minute);
  // Twice: the offset applies to the UTC point in time, not to the local time
  const approximate = local - berlinOffset(local);
  return new Date(local - berlinOffset(approximate));
}

/** Calendar day of the action, as in hasStarted() (src/lib/action-time.ts). */
function calendarDay(date: Date | string): string {
  return new Date(date).toLocaleDateString("sv-SE", { timeZone: TIME_ZONE }); // YYYY-MM-DD
}

/** When the action ends, as a point in time. Throws if the end time is unreadable */
export function endOf(action: Pick<CalendarAction, "date" | "endTime">): Date {
  return berlinToUtc(calendarDay(action.date), action.endTime);
}

export function period(action: Pick<CalendarAction, "date" | "startTime" | "endTime">) {
  return { start: berlinToUtc(calendarDay(action.date), action.startTime), end: endOf(action) };
}

/** 20261210T090000Z */
function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Escape a text value (RFC 5545, 3.3.11). */
function text(value: string): string {
  return value
    .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** Fold lines longer than 75 bytes without splitting a UTF-8 character (RFC 5545, 3.1). */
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
      limit = 74; // Continuation lines start with a space
    }
    current += characters;
    bytes += charBytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function descriptionText(t: Translate, action: CalendarAction, contact?: CalendarContact): string {
  const paragraphs: string[] = [];
  if (action.description?.trim()) paragraphs.push(action.description.trim());
  if (contact) {
    paragraphs.push(t("calendar.contact", { ...contact }));
  }
  paragraphs.push(t("calendar.changeNotice"));
  return paragraphs.join("\n\n");
}

/**
 * .ics file with one action. With `contact` (only in the email to the person
 * who signed up), the contact's details are in the description; the
 * public file contains only what the action list shows as well.
 */
export function icsFile(chapter: Pick<ChapterInfo, "origin">, locale: Locale, action: CalendarAction, contact?: CalendarContact, now: Date = new Date()): string {
  const t = translator(locale);
  const { start, end } = period(action);
  const host = new URL(chapter.origin).hostname;
  const rows = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//Aktionskoordination//${locale.toUpperCase()}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    // Same UID: a second import replaces the entry instead of duplicating it
    `UID:${action.legacyId ?? action.id}@${host}`,
    `DTSTAMP:${utcStamp(now)}`,
    ...(action.updatedAt ? [`LAST-MODIFIED:${utcStamp(new Date(action.updatedAt))}`] : []),
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${text(action.title)}`,
    `LOCATION:${text(action.address)}`,
    ...(action.latitude != null && action.longitude != null
      ? [`GEO:${action.latitude};${action.longitude}`]
      : []),
    `DESCRIPTION:${text(descriptionText(t, action, contact))}`,
    `STATUS:${action.status === "CANCELLED" ? "CANCELLED" : "CONFIRMED"}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${text(t("calendar.reminder", { title: action.title }))}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return rows.map(fold).join("\r\n") + "\r\n";
}

/** File name from date and title, ASCII only: 2026-12-10-infostand-am-markt.ics */
export function icsFileName(locale: Locale, action: Pick<CalendarAction, "date" | "title">): string {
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
  return `${calendarDay(action.date)}-${slug || translator(locale)("calendar.fileName")}.ics`;
}

// Long descriptions make the URL too long for some browsers and servers
const GOOGLE_DETAILS_MAX = 1500;

/** Link that opens a new event in Google Calendar with the details of the action. */
export function googleCalendarUrl(locale: Locale, action: CalendarAction): string {
  const { start, end } = period(action);
  let details = descriptionText(translator(locale), action);
  if (details.length > GOOGLE_DETAILS_MAX) details = `${details.slice(0, GOOGLE_DETAILS_MAX - 1)}…`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: action.title,
    dates: `${utcStamp(start)}/${utcStamp(end)}`,
    location: action.address,
    details,
    ctz: TIME_ZONE,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
