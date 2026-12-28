import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

/**
 * A new database client. The app uses the shared one from src/lib/db.ts; this
 * is for scripts and tests, which close theirs or use another database.
 */
export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      // The driver would wait forever for a database that doesn't answer
      connectionTimeoutMillis: 5_000,
    }),
  });
}
