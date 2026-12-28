/** Between the languages in the database (DE) and those of the pages (de). */
import type { Language } from "@prisma/client";
import type { Locale } from "@/i18n/locales";

const LOCALE_OF = { DE: "de", EN: "en" } as const satisfies Record<Language, Locale>;
const LANGUAGE_OF = { de: "DE", en: "EN" } as const satisfies Record<Locale, Language>;

/** null = the person has never chosen a language */
export function toLocale(language: Language | null | undefined): Locale | null {
  return language ? LOCALE_OF[language] : null;
}

/** null = the page didn't say its language, because it was opened before it could */
export function toLanguage(locale: Locale): Language;
export function toLanguage(locale: Locale | undefined): Language | null;
export function toLanguage(locale: Locale | undefined): Language | null {
  return locale ? LANGUAGE_OF[locale] : null;
}
