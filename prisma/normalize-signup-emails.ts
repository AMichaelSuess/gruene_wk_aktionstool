/**
 * One-time backfill script: normalizes existing Signup.email values
 * to trimmed lower case.
 *
 * Background: before this fix the email address was stored unchanged on
 * signup (e.g. "Max@Domain.de"). The "Meine Aktionen" overview email
 * (POST /api/signups/send-overview) now compares case-insensitively
 * (mode: "insensitive"), but inconsistently written existing data should
 * still be cleaned up once (among other things so that the
 * @@unique([actionId, email]) constraint really prevents duplicates from
 * now on).
 *
 * Usage: npm run db:normalize-emails
 */
import { createPrismaClient } from "../src/lib/prisma-client";

const prisma = createPrismaClient();

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

async function main() {
  const signups = await prisma.signup.findMany({
    select: { id: true, actionId: true, email: true, createdAt: true },
  });

  // Current state per (actionId, normalized email), to detect collisions
  const byKey = new Map<string, { id: string; email: string; createdAt: Date }[]>();
  for (const a of signups) {
    const key = `${a.actionId}::${normalize(a.email)}`;
    const list = byKey.get(key) ?? [];
    list.push(a);
    byKey.set(key, list);
  }

  let updated = 0;
  let skippedAlreadyNormalized = 0;
  let collisions = 0;

  for (const [key, rows] of byKey) {
    if (rows.length > 1) {
      // Same action + same email (after normalization) present more than once.
      // Don't delete/merge automatically — only report it so it gets checked by hand.
      collisions++;
      console.warn(
        `⚠️  Collision for ${key}: ${rows.length} signups that differ only in case ` +
          `(IDs: ${rows.map((r) => r.id).join(", ")}). Not changed automatically, please check by hand.`
      );
      continue;
    }

    const [row] = rows;
    const normalizedEmail = normalize(row.email);
    if (row.email === normalizedEmail) {
      skippedAlreadyNormalized++;
      continue;
    }

    await prisma.signup.update({
      where: { id: row.id },
      data: { email: normalizedEmail },
    });
    updated++;
  }

  console.log("");
  console.log("Summary:");
  console.log(`  Angepasst:            ${updated}`);
  console.log(`  Already normalized: ${skippedAlreadyNormalized}`);
  console.log(`  Collisions (check by hand): ${collisions}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
