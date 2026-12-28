/**
 * Runs in the container before the migrations: stops the start while the
 * database is still untouched, so the version that is running keeps working.
 * Checks the server configuration and, as long as the first chapter has no
 * settings, the variables they are imported from (src/lib/chapter-import.ts).
 *
 * Local:     npm run db:check-settings
 * Container: node dist/check-settings.js
 */
import { PrismaClient } from "@prisma/client";
import { FIRST_CHAPTER_ID, readChapterVariables } from "../src/lib/chapter-import";
import { checkConfig } from "../src/lib/config-check";

async function hasSettings(prisma: PrismaClient): Promise<boolean> {
  // The table is missing until the migration has run
  const [{ found }] = await prisma.$queryRaw<{ found: boolean }[]>`SELECT to_regclass('chapters') IS NOT NULL AS found`;
  return found && (await prisma.chapter.count({ where: { id: FIRST_CHAPTER_ID } })) > 0;
}

async function main() {
  const problems = checkConfig().errors;
  // Without a database URL there is nothing to ask
  if (process.env.DATABASE_URL) {
    const prisma = new PrismaClient();
    try {
      if (!(await hasSettings(prisma))) {
        const read = readChapterVariables(process.env);
        if (!read.ok) problems.push(...read.problems);
      }
    } finally {
      await prisma.$disconnect();
    }
  }
  if (problems.length > 0) {
    console.error(`Configuration incomplete, the database was not changed:\n- ${problems.join("\n- ")}`);
    process.exitCode = 1;
  } else {
    console.log("Configuration complete.");
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
