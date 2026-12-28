import { TIME_ZONE, type Locale } from "@/i18n/locales";

const DAY = { day: "numeric", month: "long" } as const;
const YEAR = { year: "numeric" } as const;

const STYLES = {
  /** "Mittwoch, 9. Dezember 2026", "Wednesday, 9 December 2026" */
  weekdayAndDate: { weekday: true, date: { ...DAY, ...YEAR } },
  /** "Mittwoch, 9. Dezember", "Wednesday, 9 December" */
  weekdayAndDay: { weekday: true, date: DAY },
  /** "9. Dezember 2026", "9 December 2026" */
  date: { weekday: false, date: { ...DAY, ...YEAR } },
  /** "9. Dezember", "9 December" */
  day: { weekday: false, date: DAY },
  /** "Dezember 2026", "December 2026" */
  month: { weekday: false, date: { month: "long", ...YEAR } },
} satisfies Record<string, { weekday: boolean; date: Intl.DateTimeFormatOptions }>;

// "en" alone would put the month first
const INTL_LOCALES: Record<Locale, string> = { de: "de-DE", en: "en-GB" };

/**
 * A date in words, always as the day it is in Berlin: actions are stored as
 * midnight UTC, which is the same day there but the day before in America.
 * The weekday is put in front here, because Intl writes "Wednesday 9 December"
 * or "Wednesday, 9 December" depending on its version, and the server and the
 * browser have to agree.
 */
export function formatDate(locale: Locale, date: Date | string, style: keyof typeof STYLES): string {
  const day = new Date(date);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(INTL_LOCALES[locale], { ...options, timeZone: TIME_ZONE }).format(day);
  const { weekday, date: options } = STYLES[style];
  return weekday ? `${part({ weekday: "long" })}, ${part(options)}` : part(options);
}
