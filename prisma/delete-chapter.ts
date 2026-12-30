/**
 * Deletes an archived chapter or a draft for good, with its actions, signups, teams and
 * statistics, and the accounts that belong to no other chapter. Only possible with access
 * to the server, never in the app. Make a backup first: there is no way back.
 *
 * Without --confirm it only says what it would delete.
 *
 * Local:     npm run db:delete-chapter -- <hostname or ID> [--confirm]
 * Container: node dist/delete-chapter.js <hostname or ID> [--confirm]
 */
import { prisma } from "../src/lib/db";
import { deleteChapter } from "../src/lib/delete-chapter";
import { normalizeHost } from "../src/lib/hosts";
import { isUuid } from "../src/lib/ids";

class UsageError extends Error {}

async function main() {
  const args = process.argv.slice(2);
  const confirmed = args.includes("--confirm");
  const rest = args.filter((arg) => arg !== "--confirm");
  if (rest.length !== 1 || rest[0].startsWith("-")) throw new UsageError("Usage: delete-chapter <hostname or ID> [--confirm]");

  const [name] = rest;
  const chapter = await prisma.chapter.findFirst({
    where: isUuid(name) ? { id: name } : { domains: { some: { hostname: normalizeHost(name) ?? "" } } },
    select: { id: true, fullName: true, status: true, _count: { select: { actions: true, memberships: true } } },
  });
  if (!chapter) throw new UsageError(`No chapter has the address or ID ${name}`);
  const { id, fullName, status, _count } = chapter;
  const signups = await prisma.signup.count({ where: { chapterId: id } });
  console.log(`${fullName ?? "(no name)"} (${status}, ${id}): ${_count.actions} actions, ${signups} signups, ${_count.memberships} members`);
  if (!confirmed) {
    console.log("Nothing was deleted. Make a backup, then run it again with --confirm.");
    return;
  }
  const result = await deleteChapter(id);
  if (!result.deleted) throw new UsageError(result.reason);
  console.log(`Deleted, together with ${result.accounts} of ${result.members} accounts. The others still belong to another chapter.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof UsageError ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
