/**
 * Kalendereinträge: Berliner Ortszeit → UTC, .ics nach RFC 5545, Google-Link.
 */
import { describe, it, expect } from "vitest";
import { berlinZuUtc, googleKalenderUrl, icsDatei, icsDateiname, zeitraum, type KalenderAktion } from "@/lib/kalender";

// So liefert Prisma ein @db.Date-Feld
const AKTION = {
  id: "aktion-1",
  title: "Infostand am Markt",
  description: null,
  date: new Date("2026-12-10T00:00:00.000Z"),
  startTime: "10:00",
  endTime: "12:30",
  address: "Alexanderplatz 1, 10178 Berlin",
} satisfies KalenderAktion;

const JETZT = new Date("2026-12-01T08:00:00Z");

/** Entfaltete Zeilen der Datei */
function zeilen(ics: string): string[] {
  return ics.replace(/\r\n /g, "").split("\r\n");
}

describe("berlinZuUtc", () => {
  it("Winterzeit: UTC+1", () => {
    expect(berlinZuUtc("2026-12-10", "10:00").toISOString()).toBe("2026-12-10T09:00:00.000Z");
  });

  it("Sommerzeit: UTC+2", () => {
    expect(berlinZuUtc("2026-07-10", "10:00").toISOString()).toBe("2026-07-10T08:00:00.000Z");
  });

  it("Tag der Zeitumstellung (29. März 2026, 2 Uhr → 3 Uhr)", () => {
    expect(berlinZuUtc("2026-03-29", "01:30").toISOString()).toBe("2026-03-29T00:30:00.000Z");
    expect(berlinZuUtc("2026-03-29", "10:00").toISOString()).toBe("2026-03-29T08:00:00.000Z");
  });

  it("Rückstellung (25. Oktober 2026)", () => {
    expect(berlinZuUtc("2026-10-25", "10:00").toISOString()).toBe("2026-10-25T09:00:00.000Z");
  });

  it("zeitraum nimmt den Kalendertag aus datum, auch als JSON-String", () => {
    const { start, ende } = zeitraum({ ...AKTION, date: "2026-12-10T00:00:00.000Z" });
    expect(start.toISOString()).toBe("2026-12-10T09:00:00.000Z");
    expect(ende.toISOString()).toBe("2026-12-10T11:30:00.000Z");
  });
});

describe("icsDatei", () => {
  it("enthält den Termin in UTC mit fester UID", () => {
    const z = zeilen(icsDatei(AKTION, undefined, JETZT));
    expect(z[0]).toBe("BEGIN:VCALENDAR");
    expect(z).toContain("METHOD:PUBLISH");
    expect(z).toContain("DTSTART:20261210T090000Z");
    expect(z).toContain("DTEND:20261210T113000Z");
    expect(z).toContain("DTSTAMP:20261201T080000Z");
    expect(z.some((l) => /^UID:aktion-1@[^@\s]+$/.test(l))).toBe(true);
    expect(z).toContain("SUMMARY:Infostand am Markt");
    expect(z).toContain("STATUS:CONFIRMED");
    expect(z).toContain("TRIGGER:-P1D");
  });

  it("trennt Zeilen mit CRLF und endet mit CRLF", () => {
    const ics = icsDatei(AKTION, undefined, JETZT);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("maskiert Komma, Semikolon, Backslash und Zeilenumbrüche", () => {
    const z = zeilen(
      icsDatei({ ...AKTION, title: "A, B; C\\D", description: "Zeile 1\r\nZeile 2" }, undefined, JETZT)
    );
    expect(z).toContain("SUMMARY:A\\, B\\; C\\\\D");
    expect(z.find((l) => l.startsWith("DESCRIPTION:Zeile"))).toMatch(/^DESCRIPTION:Zeile 1\\nZeile 2\\n\\n/);
    expect(z).toContain("LOCATION:Alexanderplatz 1\\, 10178 Berlin");
  });

  it("ein Titel kann keine eigenen Felder einschleusen", () => {
    const z = zeilen(icsDatei({ ...AKTION, title: "X\nATTENDEE:mailto:a@b.de" }, undefined, JETZT));
    expect(z.filter((l) => l.startsWith("ATTENDEE"))).toEqual([]);
  });

  it("faltet lange Zeilen bei 75 Byte, ohne Umlaute zu teilen", () => {
    const beschreibung = "Wir verteilen Flyer für die Grünen am Mauerpark. ".repeat(10);
    const ics = icsDatei({ ...AKTION, description: beschreibung }, undefined, JETZT);
    for (const zeile of ics.split("\r\n")) {
      expect(Buffer.byteLength(zeile, "utf8")).toBeLessThanOrEqual(75);
    }
    expect(Buffer.from(ics, "utf8").toString("utf8")).not.toContain("�");
    expect(zeilen(ics).find((l) => l.startsWith("DESCRIPTION:"))).toContain(beschreibung.trim());
  });

  it("öffentliche Datei ohne Kontaktdaten, E-Mail-Anhang mit", () => {
    const kontakt = { name: "Lara Test", email: "lara@test.de", telefon: "030 123456" };
    expect(icsDatei(AKTION, undefined, JETZT)).not.toContain("lara@test.de");
    const mitKontakt = zeilen(icsDatei(AKTION, kontakt, JETZT)).join("\n");
    expect(mitKontakt).toContain("Ansprechperson: Lara Test · lara@test.de · 030 123456");
  });

  it("abgesagte Aktion: STATUS:CANCELLED", () => {
    expect(zeilen(icsDatei({ ...AKTION, status: "CANCELLED" }, undefined, JETZT))).toContain("STATUS:CANCELLED");
  });

  it("Koordinaten als GEO, wenn vorhanden", () => {
    expect(zeilen(icsDatei({ ...AKTION, latitude: 52.52, longitude: 13.41 }, undefined, JETZT))).toContain(
      "GEO:52.52;13.41"
    );
    expect(icsDatei(AKTION, undefined, JETZT)).not.toContain("GEO:");
  });
});

describe("icsDateiname", () => {
  it("nur ASCII, mit Datum", () => {
    expect(icsDateiname({ ...AKTION, title: "Straßenfest Grüne Woche!" })).toBe(
      "2026-12-10-strassenfest-gruene-woche.ics"
    );
  });

  it("Titel ohne Buchstaben → aktion", () => {
    expect(icsDateiname({ ...AKTION, title: "🌻🌻🌻" })).toBe("2026-12-10-aktion.ics");
  });
});

describe("googleKalenderUrl", () => {
  it("führt immer zu calendar.google.com, mit den Angaben der Aktion", () => {
    const url = new URL(googleKalenderUrl({ ...AKTION, title: "javascript:alert(1)" }));
    expect(url.origin).toBe("https://calendar.google.com");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("javascript:alert(1)");
    expect(url.searchParams.get("dates")).toBe("20261210T090000Z/20261210T113000Z");
    expect(url.searchParams.get("location")).toBe(AKTION.address);
    expect(url.searchParams.get("ctz")).toBe("Europe/Berlin");
  });

  it("kürzt lange Beschreibungen", () => {
    const url = new URL(googleKalenderUrl({ ...AKTION, description: "x".repeat(5000) }));
    expect(url.searchParams.get("details")!.length).toBeLessThanOrEqual(1500);
  });
});
