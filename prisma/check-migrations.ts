/**
 * Checks that the migrations build exactly the database schema.prisma
 * describes: applies all of them to an empty shadow database and diffs
 * the result against the schema. Fails on any difference, e.g. a model or
 * column renamed in schema.prisma without a migration, or a hand-written
 * migration whose renames don't match the schema (index and constraint
 * names included).
 *
 * The shadow database is `<name>_shadow` next to DATABASE_URL (or
 * SHADOW_DATABASE_URL) and is wiped on every run, so any other name is
 * refused.
 *
 *   npm run db:check-migrations
 */
import { spawnSync } from "child_process";
import { createPrismaClient } from "../src/lib/prisma-client";

function shadowDatabaseUrl(): string {
  if (process.env.SHADOW_DATABASE_URL) return process.env.SHADOW_DATABASE_URL;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing in .env");
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `${url.pathname.replace(/^\//, "")}_shadow`;
  return url.toString();
}

const shadowUrl = shadowDatabaseUrl();
if (!new URL(shadowUrl).pathname.endsWith("_shadow")) {
  throw new Error(`Shadow database must end in "_shadow": ${new URL(shadowUrl).pathname}`);
}

// Prisma doesn't create it for `migrate diff`
async function ensureShadowDatabase() {
  const name = new URL(shadowUrl).pathname.replace(/^\//, "");
  const prisma = createPrismaClient();
  try {
    const found = await prisma.$queryRaw<unknown[]>`SELECT 1 FROM pg_database WHERE datname = ${name}`;
    if (found.length === 0) await prisma.$executeRawUnsafe(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  await ensureShadowDatabase();
  const diff = spawnSync(
    "npx",
    [
      "prisma",
      "migrate",
      "diff",
      "--from-migrations",
      "prisma/migrations",
      "--to-schema",
      "prisma/schema.prisma",
      "--script",
      "--exit-code",
    ],
    // prisma.config.ts passes the shadow database on
    { encoding: "utf8", env: { ...process.env, SHADOW_DATABASE_URL: shadowUrl } }
  );

  // --exit-code: 0 = no difference, 2 = difference, 1 = error
  if (diff.status === 0) {
    console.log("Migrations match schema.prisma.");
  } else if (diff.status === 2) {
    console.error("Migrations and schema.prisma differ. SQL that would close the gap:\n");
    console.error(diff.stdout);
    process.exit(1);
  } else {
    console.error(diff.stderr || diff.stdout);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
