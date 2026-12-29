import type { PrismaClient } from "@prisma/client";
import { withValidIds } from "./ids";
import { createPrismaClient } from "./prisma-client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient(): PrismaClient {
  const client = createPrismaClient().$extends({
    query: { $allModels: { $allOperations: ({ args, query }) => query(withValidIds(args)) } },
  });
  // Only its queries differ, not what it offers
  return client as unknown as PrismaClient;
}

/**
 * The database without the limit to one chapter: for accounts, logins, settings
 * and jobs across chapters. Everything that belongs to a chapter goes through
 * currentDb() or chapterDb() (src/lib/chapter-db.ts); ESLint lists the exceptions.
 */
export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
