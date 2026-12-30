/**
 * What the campaign header of a theme says. A new campaign gets a theme with its own texts,
 * so no chapter has to write or translate any.
 */
import { FALLBACK_LOCALE, type Locale } from "@/i18n/locales";

interface HeroTexts {
  title: string;
  text: string;
}

/** The default language is required, a language without a translation shows it */
export type ThemeTexts = Record<typeof FALLBACK_LOCALE, HeroTexts> & Partial<Record<Locale, HeroTexts>>;

export const heroTexts = (texts: ThemeTexts, locale: Locale): HeroTexts => texts[locale] ?? texts[FALLBACK_LOCALE];

export const EMERALD_TEXTS: ThemeTexts = {
  de: {
    title: "Mach mit im Wahlkampf!",
    text: "Ob Infostand, Haustür oder Plakatieren: Jede helfende Hand zählt. Wir freuen uns auf dich!",
  },
  en: {
    title: "Join our campaign!",
    text: "Info stand, door-to-door or putting up posters: every helping hand counts. We look forward to meeting you!",
  },
};
