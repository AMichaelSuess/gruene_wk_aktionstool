import { createNavigation } from "next-intl/navigation";
import { FALLBACK_LOCALE, LOCALES } from "./locales";

/**
 * Links and navigation between pages. They take paths without a language, such
 * as "/manage/teams", and stay in the one of the current page. Never use
 * next/link or the same functions of next/navigation in pages: the link would
 * go through a redirect, which may choose another language.
 */
export const { Link, redirect, usePathname, useRouter } = createNavigation({
  locales: LOCALES,
  defaultLocale: FALLBACK_LOCALE,
  localePrefix: "always",
  // Only the choice on the account page may change the language of a person
  localeCookie: false,
});
