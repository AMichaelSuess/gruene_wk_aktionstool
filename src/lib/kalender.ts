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

export interface KalenderAktion {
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
export const KALENDER_SELECT = {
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

export interface KalenderKontakt {
  name: string;
  email: string;
  telefon: string;
}

/** Abstand der Berliner Zeit zu UTC in ms zum gegebenen Zeitpunkt. */
function berlinOffset(zeitpunkt: number): number {
  const teile = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(zeitpunkt));
  const wert = (typ: string) => Number(teile.find((t) => t.type === typ)!.value);
  const alsUtc = Date.UTC(wert("year"), wert("month") - 1, wert("day"), wert("hour"), wert("minute"));
  return alsUtc - Math.floor(zeitpunkt / 60_000) * 60_000;
}

/** Berliner Ortszeit (Tag "YYYY-MM-DD", Zeit "HH:MM") als Zeitpunkt. */
export function berlinZuUtc(tag: string, zeit: string): Date {
  const [jahr, monat, t] = tag.split("-").map(Number);
  const [stunde, minute] = zeit.split(":").map(Number);
  const lokal = Date.UTC(jahr, monat - 1, t, stunde, minute);
  // Zweimal: der Abstand gilt für den UTC-Zeitpunkt, nicht für die Ortszeit
  const ungefaehr = lokal - berlinOffset(lokal);
  return new Date(lokal - berlinOffset(ungefaehr));
}

/** Kalendertag der Aktion, wie in hatBegonnen() (src/lib/aktion-zeit.ts). */
function kalenderTag(datum: Date | string): string {
  return new Date(datum).toLocaleDateString("sv-SE", { timeZone: ZONE }); // YYYY-MM-DD
}

export function zeitraum(aktion: Pick<KalenderAktion, "date" | "startTime" | "endTime">) {
  const tag = kalenderTag(aktion.date);
  return { start: berlinZuUtc(tag, aktion.startTime), ende: berlinZuUtc(tag, aktion.endTime) };
}

/** 20261210T090000Z */
function utcStempel(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Textwert maskieren (RFC 5545, 3.3.11). */
function text(wert: string): string {
  return wert
    .replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** Zeilen über 75 Byte falten, ohne ein UTF-8-Zeichen zu teilen (RFC 5545, 3.1). */
function falten(zeile: string): string {
  const encoder = new TextEncoder();
  const teile: string[] = [];
  let aktuell = "";
  let bytes = 0;
  let grenze = 75;
  for (const zeichen of zeile) {
    const laenge = encoder.encode(zeichen).length;
    if (bytes + laenge > grenze) {
      teile.push(aktuell);
      aktuell = "";
      bytes = 0;
      grenze = 74; // Folgezeilen beginnen mit einem Leerzeichen
    }
    aktuell += zeichen;
    bytes += laenge;
  }
  teile.push(aktuell);
  return teile.join("\r\n ");
}

const AENDERUNGS_HINWEIS =
  "Wenn sich an der Aktion etwas ändert oder sie abgesagt wird, bekommst du eine E-Mail.";

function beschreibungText(aktion: KalenderAktion, kontakt?: KalenderKontakt): string {
  const absaetze: string[] = [];
  if (aktion.description?.trim()) absaetze.push(aktion.description.trim());
  if (kontakt) {
    absaetze.push(`Ansprechperson: ${kontakt.name} · ${kontakt.email} · ${kontakt.telefon}`);
  }
  absaetze.push(AENDERUNGS_HINWEIS);
  return absaetze.join("\n\n");
}

/**
 * .ics-Datei mit einer Aktion. Mit `kontakt` (nur in der E-Mail an die
 * angemeldete Person) stehen die Kontaktdaten der Ansprechperson in der
 * Beschreibung; die öffentliche Datei enthält nur, was auch die Aktionsliste zeigt.
 */
export function icsDatei(aktion: KalenderAktion, kontakt?: KalenderKontakt, jetzt: Date = new Date()): string {
  const { start, ende } = zeitraum(aktion);
  const host = new URL(baseUrl).hostname;
  const zeilen = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aktionskoordination//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    // Gleiche UID: ein zweiter Import ersetzt den Eintrag statt ihn zu verdoppeln
    `UID:${aktion.id}@${host}`,
    `DTSTAMP:${utcStempel(jetzt)}`,
    ...(aktion.updatedAt ? [`LAST-MODIFIED:${utcStempel(new Date(aktion.updatedAt))}`] : []),
    `DTSTART:${utcStempel(start)}`,
    `DTEND:${utcStempel(ende)}`,
    `SUMMARY:${text(aktion.title)}`,
    `LOCATION:${text(aktion.address)}`,
    ...(aktion.latitude != null && aktion.longitude != null
      ? [`GEO:${aktion.latitude};${aktion.longitude}`]
      : []),
    `DESCRIPTION:${text(beschreibungText(aktion, kontakt))}`,
    `STATUS:${aktion.status === "CANCELLED" ? "CANCELLED" : "CONFIRMED"}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${text(`Morgen: ${aktion.title}`)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return zeilen.map(falten).join("\r\n") + "\r\n";
}

/** Dateiname aus Datum und Titel, nur ASCII: 2026-12-10-infostand-am-markt.ics */
export function icsDateiname(aktion: Pick<KalenderAktion, "date" | "title">): string {
  const slug = aktion.title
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
  return `${kalenderTag(aktion.date)}-${slug || "aktion"}.ics`;
}

// Lange Beschreibungen machen die URL zu lang für manche Browser und Server
const GOOGLE_DETAILS_MAX = 1500;

/** Link, der in Google Kalender einen neuen Termin mit den Angaben der Aktion öffnet. */
export function googleKalenderUrl(aktion: KalenderAktion): string {
  const { start, ende } = zeitraum(aktion);
  let details = beschreibungText(aktion);
  if (details.length > GOOGLE_DETAILS_MAX) details = `${details.slice(0, GOOGLE_DETAILS_MAX - 1)}…`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: aktion.title,
    dates: `${utcStempel(start)}/${utcStempel(ende)}`,
    location: aktion.address,
    details,
    ctz: ZONE,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
