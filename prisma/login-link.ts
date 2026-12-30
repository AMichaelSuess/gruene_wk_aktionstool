/**
 * Emergency access: prints a login link for an existing active account, for
 * example when emails don't arrive. The link only replaces the email; the
 * password is still required. --reset-password also sets a new one, for the
 * last remaining admin who forgot theirs.
 *
 * With several chapters, --chapter names one by its address: a link works only there.
 *
 * Local:     npm run db:login-link -- <email> [--reset-password] [--chapter <hostname>]
 * Container: node dist/login-link.js <email> [--reset-password] [--chapter <hostname>]
 */
import { parseArgs } from "node:util";
import bcrypt from "bcryptjs";
import { FALLBACK_LOCALE } from "../src/i18n/locales";
import { prisma } from "../src/lib/db";
import { normalizeHost, originOf } from "../src/lib/hosts";
import { toLocale } from "../src/lib/language";
import { createLoginLink } from "../src/lib/login-link";
import { LOGIN_LINK_MINUTES } from "../src/lib/login-link-config";
import { generatePassword } from "../src/lib/password";
import { findMember, loginMethodOf } from "../src/lib/members";

class UsageError extends Error {}
const USAGE = "Usage: login-link <email> [--reset-password] [--chapter <hostname>]";

function readArguments() {
  try {
    return parseArgs({ options: { "reset-password": { type: "boolean" }, chapter: { type: "string" } }, allowPositionals: true });
  } catch {
    throw new UsageError(USAGE);
  }
}

/** The chapter with this address, or the only one there is */
async function findChapter(host: string | undefined): Promise<{ id: string; origin: string }> {
  const domains = await prisma.chapterDomain.findMany({ where: { isPrimary: true, chapter: { status: "LIVE" } }, orderBy: { createdAt: "asc" } });
  const known = domains.map(({ hostname }) => hostname).join(", ");
  if (host === undefined && domains.length !== 1) {
    throw new UsageError(domains.length === 0 ? "No chapter has an address yet, start the app first" : `Which chapter? Add --chapter with one of: ${known}`);
  }
  const domain = host === undefined ? domains[0] : domains.find(({ hostname }) => hostname === normalizeHost(host));
  if (!domain) throw new UsageError(`No chapter has the address ${host}. There are: ${known}`);
  return { id: domain.chapterId, origin: originOf(domain.hostname) };
}

async function main() {
  const { values, positionals: rest } = readArguments();
  const resetPassword = values["reset-password"] === true;
  if (rest.length !== 1) throw new UsageError(USAGE);
  const chapter = await findChapter(values.chapter);

  const email = rest[0].trim().toLowerCase();
  const user = await findMember(chapter.id, { email });
  if (!user) throw new UsageError(`No account with the address ${email} in this chapter`);
  if (!user.active) throw new UsageError(`The account ${email} is inactive`);
  if (loginMethodOf(user) !== "password") throw new UsageError(`The role ${user.role} logs in without a password, with the link from the login page only`);

  if (!user.password && !resetPassword) {
    throw new UsageError(`${email} has no password yet, so a link alone doesn't help. Add --reset-password to set one`);
  }

  if (resetPassword) {
    const password = generatePassword();
    await prisma.user.update({
      where: { id: user.id, sessionVersion: user.sessionVersion },
      data: {
        password: await bcrypt.hash(password, 12),
        mustChangePassword: true,
        sessionVersion: { increment: 1 },
      },
    });
    console.log(`New password for ${email}: ${password}`);
    console.log("All sessions of this account have ended. The password must be changed after the login.\n");
  }

  console.log(`Login link for ${email}, valid for ${LOGIN_LINK_MINUTES} minutes and one login:`);
  console.log(await createLoginLink(chapter, toLocale(user.locale) ?? FALLBACK_LOCALE, user.email));
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof UsageError ? `ERROR: ${error.message}` : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
