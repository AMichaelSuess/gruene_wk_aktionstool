/**
 * Configuration of the Prisma CLI (migrate, db seed, studio). The app doesn't
 * read it: it connects through src/lib/prisma-client.ts.
 *
 * The container runs it as well ("migrate deploy" at the start), where only the
 * CLI is installed: import nothing but types here.
 */
import { existsSync } from "node:fs";
import type { PrismaConfig } from "prisma/config";

// Prisma doesn't read .env by itself. Variables that are already set win.
if (existsSync(".env")) process.loadEnvFile(".env");

export default {
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "npx tsx prisma/seed.ts",
  },
  datasource: {
    // Missing during the Docker build, where "prisma generate" doesn't need it
    url: process.env.DATABASE_URL ?? "",
    // Only prisma/check-migrations.ts sets it; "migrate dev" creates its own
    ...(process.env.SHADOW_DATABASE_URL ? { shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL } : {}),
  },
} satisfies PrismaConfig;
