/**
 * Runs in the container before the migrations: stops the start while the
 * database is still untouched, so the version that is running keeps working.
 * Checks the server configuration and the settings of the first chapter, or the
 * variables they are imported from while it has none (src/lib/chapter-import.ts).
 *
 * Local:     npm run db:check-settings
 * Container: node dist/check-settings.js
 */
import type { PrismaClient } from "@prisma/client";
import { settingsProblems } from "../src/lib/chapter-defaults";
import { FIRST_CHAPTER_ID, readChapterVariables, readFirstHostname } from "../src/lib/chapter-import";
import { checkConfig } from "../src/lib/config-check";
import { createPrismaClient } from "../src/lib/prisma-client";
import { logServerError } from "../src/lib/audit";

async function storedSettings(prisma: PrismaClient) {
  // The table is missing until the migration has run
  const [{ found }] = await prisma.$queryRaw<{ found: boolean }[]>`SELECT to_regclass('chapters') IS NOT NULL AS found`;
  if (!found) return null;
  const settings = await prisma.chapter.findUnique({
    where: { id: FIRST_CHAPTER_ID },
    // Only these: a column that a later migration adds doesn't exist yet
    select: { shortName: true, dpoName: true, teamNames: true, privacyPolicyDate: true },
  });
  // Still the empty draft from the migration: the server is about to import the variables
  return settings?.shortName ? settings : null;
}

async function hasAddress(prisma: PrismaClient): Promise<boolean> {
  const [{ found }] = await prisma.$queryRaw<{ found: boolean }[]>`SELECT to_regclass('chapter_domains') IS NOT NULL AS found`;
  return found && (await prisma.chapterDomain.count({ where: { chapterId: FIRST_CHAPTER_ID } })) > 0;
}

async function main() {
  const problems = checkConfig();
  // Without a database URL there is nothing to ask
  if (process.env.DATABASE_URL) {
    const prisma = createPrismaClient();
    try {
      const settings = await storedSettings(prisma);
      if (settings) {
        problems.push(...settingsProblems(settings, process.env));
      } else {
        const read = readChapterVariables(process.env);
        if (!read.ok) problems.push(...read.problems);
      }
      const hostname = readFirstHostname(process.env);
      if ("problem" in hostname && !(await hasAddress(prisma))) problems.push(hostname.problem);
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
  logServerError("check-settings", error);
  process.exitCode = 1;
});
