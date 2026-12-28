import { useLocale } from "next-intl";
import { signOut } from "next-auth/react";
import { localePath } from "@/i18n/locales";

/** Logs out and opens a page, e.g. "/login?accountDeleted=1", in the current language */
export function useLogOut() {
  const locale = useLocale();
  return (path: string) => signOut({ callbackUrl: localePath(locale, path) });
}
