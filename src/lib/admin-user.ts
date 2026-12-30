import type { ChapterDb } from "./chapter-db";
import type { Prisma } from "@prisma/client";
import { MANAGED_IN_CHAPTER } from "./members";
import { fullName } from "./person-name";
import { isStaff } from "./roles";

const DETAILS = {
  user: { select: { id: true, firstName: true, lastName: true, email: true, mustChangePassword: true } },
  teams: { include: { team: true } },
} satisfies Prisma.MembershipInclude;

type MembershipWithDetails = Prisma.MembershipGetPayload<{ include: typeof DETAILS }>;

/** Has not logged in here since the invitation: admins see the name they typed, and nothing the account says */
export const isPending = (membership: { invitedFirstName: string | null }) => membership.invitedFirstName !== null;

/** The name admins and experts of the chapter see */
export const nameInChapter = (
  membership: Pick<MembershipWithDetails, "invitedFirstName" | "invitedLastName">,
  user: { firstName: string; lastName: string | null }
) =>
  membership.invitedFirstName !== null
    ? { firstName: membership.invitedFirstName, lastName: membership.invitedLastName }
    : { firstName: user.firstName, lastName: user.lastName };

/**
 * A member as admins of the chapter see it: without what belongs to the person or to the
 * app alone (contact details, consent, last login), and without a hint at other chapters.
 */
function adminUser({ user, teams, ...membership }: MembershipWithDetails, actions: number) {
  const pending = isPending(membership);
  const name = nameInChapter(membership, user);
  return {
    id: user.id,
    email: user.email,
    ...name,
    name: fullName(name),
    role: membership.role,
    active: membership.active,
    platformAdmin: false,
    createdAt: membership.createdAt,
    // Invited, but has not chosen a password or, with one from another chapter, not been here yet
    mustChangePassword: isStaff(membership) && (pending || user.mustChangePassword),
    teams: teams.map(({ team }) => team),
    // Actions the person created in this chapter
    _count: { actions },
  };
}

/** The members of the chapter, or those of them that meet the filter */
export async function adminUsers(db: ChapterDb, where?: Prisma.MembershipWhereInput) {
  const members = await db.membership.findMany({ where: { ...where, ...MANAGED_IN_CHAPTER }, include: DETAILS });
  const created = await db.action.groupBy({
    by: ["createdById"],
    where: { createdById: { in: members.map(({ userId }) => userId) } },
    _count: true,
  });
  const actions = new Map(created.map(({ createdById, _count }) => [createdById, _count]));
  return members.map((member) => adminUser(member, actions.get(member.userId) ?? 0));
}

/** One member; null if the person doesn't belong to the chapter, or is a platform admin */
export async function findAdminUser(db: ChapterDb, userId: string) {
  return (await adminUsers(db, { userId })).at(0) ?? null;
}

