import { describe, expect, it } from "vitest";
import { addDays } from "date-fns/addDays";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { formatDate } from "@/lib/dates";

const DATE = "2026-12-09T00:00:00.000Z";

describe("formatDate", () => {
  it("writes the date the way each language does", () => {
    expect(formatDate("de", DATE, "weekdayAndDate")).toBe("Mittwoch, 9. Dezember 2026");
    expect(formatDate("de", DATE, "weekdayAndDay")).toBe("Mittwoch, 9. Dezember");
    expect(formatDate("de", DATE, "date")).toBe("9. Dezember 2026");
    expect(formatDate("de", DATE, "month")).toBe("Dezember 2026");
    // The day comes first in English too, so it can't be mistaken for the American order
    expect(formatDate("en", DATE, "weekdayAndDate")).toBe("Wednesday, 9 December 2026");
    expect(formatDate("en", DATE, "weekdayAndDay")).toBe("Wednesday, 9 December");
    expect(formatDate("en", DATE, "date")).toBe("9 December 2026");
    expect(formatDate("en", DATE, "month")).toBe("December 2026");
  });

  it("shows the day in Berlin, wherever the server or the visitor is", () => {
    expect(formatDate("en", "2026-07-01T22:30:00Z", "date")).toBe("2 July 2026");
    expect(formatDate("en", "2026-07-01T21:30:00Z", "date")).toBe("1 July 2026");
  });

  it("writes every day of a year exactly as before, when date-fns did it", () => {
    // Noon, so it is the same day here and in Berlin
    const start = new Date(2028, 0, 1, 12);
    for (let i = 0; i < 366; i++) {
      const day = addDays(start, i);
      expect(formatDate("de", day, "weekdayAndDate")).toBe(format(day, "EEEE, d. MMMM yyyy", { locale: de }));
    }
  });
});
