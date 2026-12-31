/**
 * Runs in the container before the migrations: stops the start while the
 * database is still untouched, so the version that is running keeps working.
 * Checks the server configuration, the settings of the chapters and whether the
 * first one has an address, or NEXTAUTH_URL while it has none.
 *
 * Local:     npm run db:check-settings
 * Container: node dist/check-settings.js
 */
import { checkConfig } from "../src/lib/config-check";
import { FIRST_CHAPTER_ID, readFirstHostname } from "../src/lib/first-chapter";
import { createPrismaClient } from "../src/lib/prisma-client";
import { incompleteChapters } from "../src/lib/startup";

async function main() {
  const problems = checkConfig();
  // Without a database URL there is nothing to ask
  if (process.env.DATABASE_URL) {
    const prisma = createPrismaClient();
    try {
      // The last table that the queries below need; missing until its migration has run
      const [{ migrated }] = await prisma.$queryRaw<{ migrated: boolean }[]>`SELECT to_regclass('chapter_domains') IS NOT NULL AS migrated`;
      if (migrated) problems.push(...(await incompleteChapters(prisma)));
      const hasAddress = migrated && (await prisma.chapterDomain.count({ where: { chapterId: FIRST_CHAPTER_ID } })) > 0;
      const hostname = readFirstHostname(process.env);
      if ("problem" in hostname && !hasAddress) problems.push(hostname.problem);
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
