/**
 * Emergency access: prints a login link for an existing active account, for
 * example when emails don't arrive. The link only replaces the email; the
 * password is still required. --reset-password also sets a new one, for the
 * last remaining admin who forgot theirs.
 *
 * Local:     npm run db:login-link -- <email> [--reset-password]
 * Container: node dist/login-link.js <email> [--reset-password]
 */
import bcrypt from "bcryptjs";
import { FALLBACK_LOCALE } from "../src/i18n/locales";
import { prisma } from "../src/lib/db";
import { toLocale } from "../src/lib/language";
import { createLoginLink } from "../src/lib/login-link";
import { LOGIN_LINK_MINUTES } from "../src/lib/login-link-config";
import { generatePassword } from "../src/lib/password";
import { isStaff } from "../src/lib/roles";

class UsageError extends Error {}

async function main() {
  const args = process.argv.slice(2);
  const resetPassword = args.includes("--reset-password");
  const rest = args.filter((arg) => arg !== "--reset-password");
  if (rest.length !== 1 || rest[0].startsWith("-")) {
    throw new UsageError("Usage: login-link <email> [--reset-password]");
  }
  if (!process.env.NEXTAUTH_URL) throw new UsageError("NEXTAUTH_URL is missing (base of the link)");

  const email = rest[0].trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new UsageError(`No account with the address ${email}`);
  if (!user.active) throw new UsageError(`The account ${email} is inactive`);
  if (!isStaff(user)) throw new UsageError(`The role ${user.role} logs in without a password, with the link from the login page only`);

  if (!user.password && !resetPassword) {
    throw new UsageError(`${email} has no password yet, so a link alone doesn't help. Add --reset-password to set one`);
  }

  if (resetPassword) {
    const password = generatePassword();
    await prisma.user.update({
      where: { id: user.id, role: user.role },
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
  console.log(await createLoginLink(toLocale(user.locale) ?? FALLBACK_LOCALE, user.email));
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof UsageError ? `ERROR: ${error.message}` : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
