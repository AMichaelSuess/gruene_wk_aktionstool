/** The language of a visitor whose address doesn't say it, see src/proxy.ts. */
import { isLocale, LANGUAGE_COOKIE_MONTHS, type Locale } from "@/i18n/locales";

/** Set only when someone chooses a language on the account page, never for other visitors */
export const LANGUAGE_COOKIE = "language";

export function languageCookieOptions() {
  return {
    httpOnly: true,
    secure: (process.env.NEXTAUTH_URL ?? "").startsWith("https://"),
    sameSite: "lax",
    path: "/",
    maxAge: (LANGUAGE_COOKIE_MONTHS / 12) * 365 * 24 * 60 * 60,
  } as const;
}

/**
 * The language the browser asks for most, of those we have: "fr, en;q=0.8" →
 * "en". null = none of them. The header comes from the visitor, so the result
 * is always one of our own languages, never a part of the header.
 */
export function browserLocale(acceptLanguage: string | null): Locale | null {
  let best: { locale: Locale; weight: number } | null = null;
  for (const entry of (acceptLanguage ?? "").split(",")) {
    const [tag, ...parameters] = entry.trim().toLowerCase().split(";");
    // "en-GB" counts as "en"
    const locale = tag.trim().split("-")[0];
    const quality = parameters.map((parameter) => parameter.trim()).find((parameter) => parameter.startsWith("q="));
    const weight = quality ? Number(quality.slice(2)) : 1;
    // Of two that are wanted equally, the first one counts
    if (isLocale(locale) && weight > (best?.weight ?? 0)) best = { locale, weight };
  }
  return best?.locale ?? null;
}
