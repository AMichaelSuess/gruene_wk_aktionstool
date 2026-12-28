/** Which language an email is written in, for emails that don't answer to a page. */
import type { Language } from "@prisma/client";
import type { Locale } from "@/i18n/locales";
import { logServerError } from "./audit";
import type { ChapterInfo } from "./chapter";
import { prisma } from "./db";
import { toLocale } from "./language";

/**
 * Looks up the accounts with these addresses and returns a function that names
 * the language for each of them: the one saved in the account, then the one of
 * the signup, then the default of the chapter. Only call it after the response
 * to a visitor, as it depends on whether there is an account. Never throws: an
 * email in the default language is better than none.
 */
export async function recipientLocales(
  chapter: Pick<ChapterInfo, "defaultLocale">,
  emails: string[]
): Promise<(email: string, signup?: Language | null) => Locale> {
  const saved = new Map<string, Language | null>();
  try {
    const users = await prisma.user.findMany({
      where: { email: { in: [...new Set(emails)] }, locale: { not: null } },
      select: { email: true, locale: true },
    });
    for (const user of users) saved.set(user.email, user.locale);
  } catch (error) {
    logServerError("recipientLocales", error);
  }
  return (email, signup) => toLocale(saved.get(email) ?? signup) ?? chapter.defaultLocale;
}
