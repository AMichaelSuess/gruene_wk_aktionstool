/** Who belongs to a chapter. For now every account does; memberships come with the second chapter */
import { ANONYMOUS_DOMAIN } from "./anonymize";
import type { ChapterDb } from "./chapter-db";
import { prisma } from "./db";
import { STAFF_ROLES } from "./roles";

/** Experts and admins, of all teams or of these. Neither volunteers nor deleted people whose actions remain */
export function countStaff(db: ChapterDb, teamIds: string[] | null): Promise<number> {
  return prisma.user.count({
    where: {
      role: { in: STAFF_ROLES },
      NOT: { email: { endsWith: ANONYMOUS_DOMAIN } },
      ...(teamIds ? { teams: { some: { chapterId: db.chapterId, teamId: { in: teamIds } } } } : {}),
    },
  });
}
