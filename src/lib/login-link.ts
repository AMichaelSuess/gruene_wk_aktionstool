import { createHash, randomBytes } from "crypto";
import type { Prisma } from "@prisma/client";
import { localePath, type Locale } from "@/i18n/locales";
import { prisma } from "./db";
import { LOGIN_LINK_MINUTES } from "./login-link-config";

/**
 * Login links. Whoever opens the link has access to the mailbox. For
 * volunteers that is the login, for staff only the first of two steps: the
 * password is still checked separately (src/lib/credentials.ts).
 *
 * The token holds an email address, no role and no user ID: what it opens is
 * decided by the account that has this address at the moment of the login.
 */
const MAX_ATTEMPTS = 5;

/** The database only holds the hash, so a leaked backup opens no account. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a token for the address. Whoever gets it has shown access to the mailbox. */
export async function createLoginToken(email: string, db: Prisma.TransactionClient = prisma): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.loginToken.create({
    data: {
      tokenHash: hashToken(token),
      email,
      expiresAt: new Date(Date.now() + LOGIN_LINK_MINUTES * 60 * 1000),
    },
  });
  return token;
}

/**
 * Link for an email, to the page in its language. The token is in the URL fragment, which browsers never
 * send: it reaches neither the server log nor the proxy log.
 */
export function linkWithToken(locale: Locale, path: string, token: string): string {
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3200";
  return `${new URL(baseUrl).origin}${localePath(locale, path)}#token=${token}`;
}

export async function createLoginLink(locale: Locale, email: string): Promise<string> {
  return linkWithToken(locale, "/login/confirm", await createLoginToken(email));
}

/** Not expired and not used up by wrong passwords */
function usable(token: string) {
  return {
    tokenHash: hashToken(token),
    expiresAt: { gt: new Date() },
    failedAttempts: { lt: MAX_ATTEMPTS },
  };
}

/** The address a valid token was sent to. Changes nothing. */
export async function findLoginToken(token: string): Promise<{ email: string } | null> {
  return prisma.loginToken.findFirst({ where: usable(token), select: { email: true } });
}

/**
 * Counts an attempt before its password is checked, in one statement: parallel
 * requests can't try more passwords than allowed. A correct password deletes
 * the token, so what remains counted are the failed attempts.
 */
export async function takeLoginAttempt(token: string): Promise<boolean> {
  const { count } = await prisma.loginToken.updateMany({
    where: usable(token),
    data: { failedAttempts: { increment: 1 } },
  });
  return count === 1;
}

/** Uses up the token. Only one of several parallel requests gets true. */
export async function redeemLoginToken(token: string, db: Prisma.TransactionClient = prisma): Promise<boolean> {
  const { count } = await db.loginToken.deleteMany({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
  });
  return count === 1;
}
