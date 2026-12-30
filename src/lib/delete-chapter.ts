import { forgetChapterSettings } from "@/lib/chapter-settings";
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { prisma } from "@/lib/db";
import { endMembership } from "@/lib/delete-account";

export type DeletionResult = { deleted: false; reason: string } | { deleted: true; accounts: number; members: number };

/**
 * Deletes a chapter with everything that belongs to it, for prisma/delete-chapter.ts. Accounts
 * that belong to no other chapter go with it. If it stops halfway, running it again goes on.
 */
export async function deleteChapter(id: string): Promise<DeletionResult> {
  const chapter = await prisma.chapter.findUnique({ where: { id }, select: { status: true } });
  if (!chapter) return { deleted: false, reason: "There is no such chapter" };
  if (chapter.status === "LIVE") return { deleted: false, reason: "The chapter is live, archive it first" };
  // The start of the server expects it, see src/lib/startup.ts
  if (id === FIRST_CHAPTER_ID) return { deleted: false, reason: "The first chapter can't be deleted, the server needs it to start" };

  const where = { chapterId: id };
  // Before the accounts: nothing they created is left, so they are deleted and not anonymized
  await prisma.$transaction([
    prisma.emailLog.deleteMany({ where }),
    prisma.actionStatistic.deleteMany({ where }),
    prisma.action.deleteMany({ where }),
    prisma.team.deleteMany({ where }),
    prisma.district.deleteMany({ where }),
  ]);
  const members = await prisma.membership.findMany({ where, select: { userId: true } });
  let accounts = 0;
  for (const { userId } of members) {
    if ((await endMembership(id, userId)) === "deleted") accounts++;
  }
  // The addresses and open links go with it
  await prisma.chapter.delete({ where: { id, status: chapter.status } });
  forgetChapterSettings();
  return { deleted: true, accounts, members: members.length };
}
