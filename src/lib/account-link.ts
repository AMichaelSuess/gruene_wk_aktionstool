import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import { localePath, type Locale } from "@/i18n/locales";
import { logServerError } from "./audit";
import type { ChapterInfo } from "./chapter";
import type { ChapterDb } from "./chapter-db";
import { prisma } from "./db";
import { hashToken, linkWithToken } from "./login-link";
import { ACCOUNT_LINK_HOURS } from "./login-link-config";
import { asMember, findAccount } from "./members";
import { showInDevelopment } from "./log";

/**
 * Link "Konto anlegen" in the confirmation of a signup. The email went to the
 * mailbox of the address, so whoever opens the link has access to it, as with a
 * login link. It works longer than a login link, because people read a
 * confirmation hours later. In return it can do less: only create an account
 * for an address that has none, once. It never logs in to an existing account.
 */

/** What the confirmation email offers: a new account, or the page of an existing one */
export interface AccountLink {
  kind: "create" | "view";
  url: string;
}

async function createAccountToken(chapterId: string, email: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await prisma.accountToken.create({
    data: {
      tokenHash: hashToken(token),
      chapterId,
      email,
      expiresAt: new Date(Date.now() + ACCOUNT_LINK_HOURS * 60 * 60 * 1000),
    },
  });
  return token;
}

/**
 * The link for the confirmation to this address; null for a deactivated
 * account. Call it only after the response, because it depends on whether there
 * is an account. Never throws: the confirmation matters more than the link.
 */
export async function accountLinkFor(chapter: Pick<ChapterInfo, "id" | "origin">, locale: Locale, email: string): Promise<AccountLink | null> {
  const page = new URL(localePath(locale, "/my-signups"), chapter.origin);
  page.searchParams.set("email", email);
  const view: AccountLink = { kind: "view", url: page.href };
  try {
    // An account from another chapter gets no link that works for a day either. Behind
    // "view" is the login, whose email then asks whether to use it here, too
    const account = await findAccount({ email });
    if (account) return (asMember(account, chapter.id)?.active ?? true) ? view : null;
    // The address is for the page behind an expired link, so nobody has to type it again
    const link = linkWithToken(chapter, locale, "/login/create-account", await createAccountToken(chapter.id, email));
    const url = `${link}&${new URLSearchParams({ email }).toString()}`;
    showInDevelopment(`Account link for ${email}: ${url}`);
    return { kind: "create", url };
  } catch (error) {
    logServerError("accountLinkFor", error);
    return null;
  }
}

/** The address a valid token was sent to. Changes nothing. */
export async function findAccountToken(chapterId: string, token: string): Promise<{ email: string } | null> {
  return prisma.accountToken.findFirst({
    where: { chapterId, tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
    select: { email: true },
  });
}

/** Uses up the token. Only one of several parallel requests gets true. */
export async function redeemAccountToken(chapterId: string, token: string, db: Prisma.TransactionClient): Promise<boolean> {
  const { count } = await db.accountToken.deleteMany({
    where: { chapterId, tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
  });
  return count === 1;
}

/**
 * Name and contact details of the latest signup with this address, to fill in
 * "Konto anlegen"; null without a signup. Only for someone who has shown access
 * to the mailbox. Someone else may have entered them, so the form shows them
 * and nothing is saved before the person presses the button.
 */
export async function latestSignupDetails(db: ChapterDb, email: string) {
  return db.signup.findFirst({
    where: { email },
    orderBy: { createdAt: "desc" },
    select: { firstName: true, lastName: true, phone: true, signalName: true },
  });
}
export type SignupDetails = NonNullable<Awaited<ReturnType<typeof latestSignupDetails>>>;
