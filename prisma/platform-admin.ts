/**
 * Makes an existing admin a platform admin, who may change the settings
 * (/manage/chapter) of every chapter where they are an admin, or takes that away again. Only possible with
 * access to the server, never in the app.
 *
 * Local:     npm run db:platform-admin -- <email> [--remove]
 * Container: node dist/platform-admin.js <email> [--remove]
 */
import { createPrismaClient } from "../src/lib/prisma-client";

const prisma = createPrismaClient();

class UsageError extends Error {}

async function main() {
  const args = process.argv.slice(2);
  const remove = args.includes("--remove");
  const rest = args.filter((arg) => arg !== "--remove");
  if (rest.length !== 1 || rest[0].startsWith("-")) throw new UsageError("Usage: platform-admin <email> [--remove]");

  const email = rest[0].trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, memberships: { select: { role: true, active: true } } } });
  if (!user) throw new UsageError(`No account with the address ${email}`);
  if (!remove && !user.memberships.some(({ role, active }) => active && role === "ADMIN")) {
    throw new UsageError(`Only an admin can become a platform admin, and ${email} is an active one in no chapter`);
  }

  await prisma.user.update({ where: { id: user.id }, data: { platformAdmin: !remove } });
  console.log(`${email} is ${remove ? "no longer" : "now"} a platform admin. The menu shows it within 5 minutes or after the next login.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof UsageError ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
