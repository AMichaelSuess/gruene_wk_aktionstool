import { getRequestConfig } from "next-intl/server";
import { locale as localeInUrl } from "next/root-params";
import { FALLBACK_LOCALE, isLocale, TIME_ZONE } from "./locales";
import { MESSAGES } from "./messages";

/**
 * What next-intl uses in server components, found by its plugin in
 * next.config.ts. API routes have no language in their URL: they use
 * translator() from src/i18n/messages.ts.
 */
export default getRequestConfig(async ({ locale: asked }) => {
  const candidate = asked ?? (await localeInUrl());
  const locale = isLocale(candidate) ? candidate : FALLBACK_LOCALE;
  return { locale, messages: MESSAGES[locale], timeZone: TIME_ZONE };
});
