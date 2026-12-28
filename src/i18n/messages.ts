import { createTranslator } from "next-intl";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import { TIME_ZONE, type Locale } from "./locales";

/** English defines the keys, so a German text that is missing is a compile error */
export type Messages = typeof en;

export const MESSAGES: Record<Locale, Messages> = { de, en };

/**
 * All texts in one language, for code that doesn't belong to a page: emails,
 * exports, calendar entries. Pages use useTranslations() or getTranslations().
 */
export function translator(locale: Locale) {
  return createTranslator({ locale, messages: MESSAGES[locale], timeZone: TIME_ZONE });
}
