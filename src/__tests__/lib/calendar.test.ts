/**
 * Calendar entries: Berlin local time → UTC, .ics per RFC 5545, Google link.
 */
import { describe, it, expect } from "vitest";
import { berlinToUtc, googleCalendarUrl, icsFile, icsFileName, period, type CalendarAction } from "@/lib/calendar";
import { BERLIN_MITTE } from "../chapter-fixtures";

// This is how Prisma returns a @db.Date field
const ACTION = {
  id: "action-1",
  legacyId: null,
  title: "Infostand am Markt",
  description: null,
  date: new Date("2026-12-10T00:00:00.000Z"),
  startTime: "10:00",
  endTime: "12:30",
  address: "Alexanderplatz 1, 10178 Berlin",
} satisfies CalendarAction;

const NOW = new Date("2026-12-01T08:00:00Z");

/** Unfolded lines of the file */
function rows(ics: string): string[] {
  return ics.replace(/\r\n /g, "").split("\r\n");
}

describe("berlinToUtc", () => {
  it("standard time: UTC+1", () => {
    expect(berlinToUtc("2026-12-10", "10:00").toISOString()).toBe("2026-12-10T09:00:00.000Z");
  });

  it("daylight saving time: UTC+2", () => {
    expect(berlinToUtc("2026-07-10", "10:00").toISOString()).toBe("2026-07-10T08:00:00.000Z");
  });

  it("day of the clock change (March 29, 2026, 2:00 → 3:00)", () => {
    expect(berlinToUtc("2026-03-29", "01:30").toISOString()).toBe("2026-03-29T00:30:00.000Z");
    expect(berlinToUtc("2026-03-29", "10:00").toISOString()).toBe("2026-03-29T08:00:00.000Z");
  });

  it("change back (October 25, 2026)", () => {
    expect(berlinToUtc("2026-10-25", "10:00").toISOString()).toBe("2026-10-25T09:00:00.000Z");
  });

  it("period takes the calendar day from date, also as a JSON string", () => {
    const { start, end } = period({ ...ACTION, date: "2026-12-10T00:00:00.000Z" });
    expect(start.toISOString()).toBe("2026-12-10T09:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-10T11:30:00.000Z");
  });
});

describe("icsFile", () => {
  it("contains the event in UTC with a fixed UID", () => {
    const z = rows(icsFile(BERLIN_MITTE, "de", ACTION, undefined, NOW));
    expect(z[0]).toBe("BEGIN:VCALENDAR");
    expect(z).toContain("METHOD:PUBLISH");
    expect(z).toContain("DTSTART:20261210T090000Z");
    expect(z).toContain("DTEND:20261210T113000Z");
    expect(z).toContain("DTSTAMP:20261201T080000Z");
    expect(z.some((l) => /^UID:action-1@[^@\s]+$/.test(l))).toBe(true);
    expect(z).toContain("SUMMARY:Infostand am Markt");
    expect(z).toContain("STATUS:CONFIRMED");
    expect(z).toContain("TRIGGER:-P1D");
  });

  it("separates lines with CRLF and ends with CRLF", () => {
    const ics = icsFile(BERLIN_MITTE, "de", ACTION, undefined, NOW);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("escapes comma, semicolon, backslash and line breaks", () => {
    const z = rows(
      icsFile(BERLIN_MITTE, "de", { ...ACTION, title: "A, B; C\\D", description: "Zeile 1\r\nZeile 2" }, undefined, NOW)
    );
    expect(z).toContain("SUMMARY:A\\, B\\; C\\\\D");
    expect(z.find((l) => l.startsWith("DESCRIPTION:Zeile"))).toMatch(/^DESCRIPTION:Zeile 1\\nZeile 2\\n\\n/);
    expect(z).toContain("LOCATION:Alexanderplatz 1\\, 10178 Berlin");
  });

  it("a title cannot inject fields of its own", () => {
    const z = rows(icsFile(BERLIN_MITTE, "de", { ...ACTION, title: "X\nATTENDEE:mailto:a@b.de" }, undefined, NOW));
    expect(z.filter((l) => l.startsWith("ATTENDEE"))).toEqual([]);
  });

  it("folds long lines at 75 bytes without splitting umlauts", () => {
    const description = "Wir verteilen Flyer für die Grünen am Mauerpark. ".repeat(10);
    const ics = icsFile(BERLIN_MITTE, "de", { ...ACTION, description: description }, undefined, NOW);
    for (const row of ics.split("\r\n")) {
      expect(Buffer.byteLength(row, "utf8")).toBeLessThanOrEqual(75);
    }
    expect(Buffer.from(ics, "utf8").toString("utf8")).not.toContain("�");
    expect(rows(ics).find((l) => l.startsWith("DESCRIPTION:"))).toContain(description.trim());
  });

  it("public file without contact details, email attachment with them", () => {
    const contact = { name: "Lara Test", email: "lara@test.de", phone: "030 123456" };
    expect(icsFile(BERLIN_MITTE, "de", ACTION, undefined, NOW)).not.toContain("lara@test.de");
    const withContact = rows(icsFile(BERLIN_MITTE, "de", ACTION, contact, NOW)).join("\n");
    expect(withContact).toContain("Ansprechperson: Lara Test · lara@test.de · 030 123456");
  });

  it("cancelled action: STATUS:CANCELLED", () => {
    expect(rows(icsFile(BERLIN_MITTE, "de", { ...ACTION, status: "CANCELLED" }, undefined, NOW))).toContain("STATUS:CANCELLED");
  });

  it("coordinates as GEO when present", () => {
    expect(rows(icsFile(BERLIN_MITTE, "de", { ...ACTION, latitude: 52.52, longitude: 13.41 }, undefined, NOW))).toContain(
      "GEO:52.52;13.41"
    );
    expect(icsFile(BERLIN_MITTE, "de", ACTION, undefined, NOW)).not.toContain("GEO:");
  });
});

describe("icsFileName", () => {
  it("ASCII only, with the date", () => {
    expect(icsFileName("de", { ...ACTION, title: "Straßenfest Grüne Woche!" })).toBe(
      "2026-12-10-strassenfest-gruene-woche.ics"
    );
  });

  it('title without letters → "aktion"', () => {
    expect(icsFileName("de", { ...ACTION, title: "🌻🌻🌻" })).toBe("2026-12-10-aktion.ics");
  });
});

describe("googleCalendarUrl", () => {
  it("always leads to calendar.google.com, with the details of the action", () => {
    const url = new URL(googleCalendarUrl("de", { ...ACTION, title: "javascript:alert(1)" }));
    expect(url.origin).toBe("https://calendar.google.com");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("javascript:alert(1)");
    expect(url.searchParams.get("dates")).toBe("20261210T090000Z/20261210T113000Z");
    expect(url.searchParams.get("location")).toBe(ACTION.address);
    expect(url.searchParams.get("ctz")).toBe("Europe/Berlin");
  });

  it("shortens long descriptions", () => {
    const url = new URL(googleCalendarUrl("de", { ...ACTION, description: "x".repeat(5000) }));
    expect(url.searchParams.get("details")!.length).toBeLessThanOrEqual(1500);
  });
});
