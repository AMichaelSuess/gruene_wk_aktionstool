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

/**
 * Looks up a text by its full key, e.g. t("errors.actionFull"): translator()
 * on the server, useTranslations() in components. Functions in src/lib that
 * build text for both take it as their first parameter.
 */
export type Translate = ReturnType<typeof translator>;

/**
 * The texts the layout of a part of the app hands to the browser: what every
 * page needs, plus its own sections. The others stay on the server.
 */
export function pageMessages(locale: Locale, ...sections: (keyof Messages)[]): Partial<Messages> {
  const all = MESSAGES[locale];
  const { common, enums, fields, errors, validation, shared } = all;
  return {
    ...{ common, enums, fields, errors, validation, shared },
    ...Object.fromEntries(sections.map((section) => [section, all[section]])),
  };
}
