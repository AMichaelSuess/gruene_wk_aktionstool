import { randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import { localePath, type Locale } from "@/i18n/locales";
import { logServerError } from "./audit";
import type { ChapterDb } from "./chapter-db";
import { prisma } from "./db";
import { hashToken, linkWithToken } from "./login-link";
import { ACCOUNT_LINK_HOURS } from "./login-link-config";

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

async function createAccountToken(email: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await prisma.accountToken.create({
    data: {
      tokenHash: hashToken(token),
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
export async function accountLinkFor(locale: Locale, email: string): Promise<AccountLink | null> {
  const page = new URL(localePath(locale, "/my-signups"), process.env.NEXTAUTH_URL ?? "http://localhost:3200");
  page.searchParams.set("email", email);
  const view: AccountLink = { kind: "view", url: page.href };
  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { active: true } });
    if (user) return user.active ? view : null;
    // The address is for the page behind an expired link, so nobody has to type it again
    const link = linkWithToken(locale, "/login/create-account", await createAccountToken(email));
    const url = `${link}&${new URLSearchParams({ email }).toString()}`;
    if (process.env.NODE_ENV === "development") console.info(`Account link for ${email}: ${url}`);
    return { kind: "create", url };
  } catch (error) {
    logServerError("accountLinkFor", error);
    return null;
  }
}

/** The address a valid token was sent to. Changes nothing. */
export async function findAccountToken(token: string): Promise<{ email: string } | null> {
  return prisma.accountToken.findFirst({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
    select: { email: true },
  });
}

/** Uses up the token. Only one of several parallel requests gets true. */
export async function redeemAccountToken(token: string, db: Prisma.TransactionClient): Promise<boolean> {
  const { count } = await db.accountToken.deleteMany({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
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
