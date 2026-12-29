/** Accounts with what they are in the chapter of the tests. */
import type { PrismaClient, Role } from "@prisma/client";
import { FIRST_CHAPTER_ID } from "../src/lib/chapter-import";

interface InChapter {
  active?: boolean;
  teamIds?: string[];
  chapterId?: string;
}

/** For `data` of a new account: `{ email, firstName, ...as("EXPERT") }` */
export const as = (role: Role, { active = true, teamIds = [], chapterId = FIRST_CHAPTER_ID }: InChapter = {}) => ({
  memberships: { create: { chapterId, role, active, teams: { create: teamIds.map((teamId) => ({ teamId })) } } },
});

/** The account as it is stored now, with role, status, teams and password links in the chapter */
export async function findPerson(db: PrismaClient, where: { id: string } | { email: string }, chapterId = FIRST_CHAPTER_ID) {
  const { memberships, ...account } = await db.user.findUniqueOrThrow({
    where,
    include: { memberships: { where: { chapterId }, include: { teams: true, passwordTokens: true } } },
  });
  const [membership] = memberships;
  return { ...account, role: membership?.role, active: membership?.active, teams: membership?.teams, passwordTokens: membership?.passwordTokens };
}
