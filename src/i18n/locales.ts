/**
 * The languages of the app and their prefix in page URLs: "/de/…", "/en/…".
 * The API has no prefix.
 *
 * Shared by the proxy, next.config.ts, the server and the browser, so this
 * module imports nothing.
 */
export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Each in its own language, for the choice on the account page */
export const LOCALE_NAMES: Record<Locale, string> = { de: "Deutsch", en: "English" };

/** While nothing says otherwise */
export const FALLBACK_LOCALE = "de" satisfies Locale;

/** How long the browser keeps the language chosen on the account page. Named in the privacy policy. */
export const LANGUAGE_COOKIE_MONTHS = 12;

/** Actions take place in Germany, wherever the reader or the server is */
export const TIME_ZONE = "Europe/Berlin";

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

/**
 * Splits the pathname of a page into its language and the path the rest of the
 * app knows: "/de/manage/teams" → de, "/manage/teams". Access rules only ever
 * look at that path. null = there is no prefix.
 */
export function splitPath(pathname: string): { locale: Locale | null; path: string } {
  const first = pathname.split("/")[1];
  if (!isLocale(first)) return { locale: null, path: pathname };
  return { locale: first, path: pathname.slice(first.length + 1) || "/" };
}

/** "/login?email=…" → "/de/login?email=…" */
export function localePath(locale: Locale, path: string): string {
  return `/${locale}${path.replace(/^\/(?=$|[?#])/, "")}`;
}
