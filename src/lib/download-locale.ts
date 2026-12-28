/**
 * The language of downloads (Excel, Signal text, calendar entries). The API
 * has no language in its addresses, so the page or email with the link says it
 * in a parameter: a German page has German downloads, whatever the browser
 * prefers. Shared with the browser.
 */
import { FALLBACK_LOCALE, isLocale, type Locale } from "@/i18n/locales";

const PARAMETER = "locale";

/**
 * Address of a download in this language. German ones stay without the
 * parameter, like those in emails that were sent before there was another one.
 */
export function downloadPath(locale: Locale, path: string): string {
  if (locale === FALLBACK_LOCALE) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${PARAMETER}=${locale}`;
}

/** The language that the address of a request asks for */
export function downloadLocale(url: string): Locale {
  const locale = new URL(url).searchParams.get(PARAMETER);
  return isLocale(locale) ? locale : FALLBACK_LOCALE;
}
