/**
 * Accounts and their memberships. An account belongs to a person, a membership says what
 * they may do in one chapter: role, status and teams. Nobody but platform admins logs in to a
 * chapter without one, and the last one that ends takes the account with it (src/lib/delete-account.ts).
 */
import type { Prisma, Role } from "@prisma/client";
import { activityFields } from "./account-cleanup";
import type { ChapterDb } from "./chapter-db";
import { consentFields, type ConsentVersion } from "./consent";
import { prisma } from "./db";
import { loginMethod, STAFF_ROLES } from "./roles";

/** For queries of an account: how it logs in depends on all of its memberships */
export const WITH_MEMBERSHIPS = {
  memberships: {
    select: { chapterId: true, role: true, active: true, invitedFirstName: true, invitedLastName: true, createdAt: true, teams: { select: { teamId: true } } },
  },
} satisfies Prisma.UserInclude;

export type Account = Prisma.UserGetPayload<{ include: typeof WITH_MEMBERSHIPS }>;
type Membership = Account["memberships"][number];

/** An account as a member of one chapter */
export type Member = Account & { chapterId: string; role: Role; active: boolean; teamIds: string[] };

const ACTIVE_ADMIN = { role: "ADMIN", active: true } as const;

/**
 * What the account may do in the chapter; null if nothing. For logins and access checks. Platform
 * admins are admins of every chapter, whatever memberships they have (src/lib/platform-admins.ts).
 */
export function asMember(account: Account | null, chapterId: string): Member | null {
  if (account?.platformAdmin) return { ...account, ...ACTIVE_ADMIN, chapterId, teamIds: [] };
  return asStoredMember(account, chapterId);
}

/**
 * The membership, for whoever manages the members of the chapter; null if there is none. Also
 * for a platform admin: theirs has no effect while they are one, and no chapter changes it.
 */
export function asStoredMember(account: Account | null, chapterId: string): Member | null {
  const membership = account?.memberships.find((m) => m.chapterId === chapterId);
  if (!account || account.platformAdmin || !membership) return null;
  return { ...account, chapterId, role: membership.role, active: membership.active, teamIds: membership.teams.map(({ teamId }) => teamId) };
}

export function findAccount(where: { id: string } | { email: string }): Promise<Account | null> {
  return prisma.user.findUnique({ where, include: WITH_MEMBERSHIPS });
}

export async function findMember(chapterId: string, where: { id: string } | { email: string }): Promise<Member | null> {
  return asMember(await findAccount(where), chapterId);
}

export async function findStoredMember(chapterId: string, id: string): Promise<Member | null> {
  return asStoredMember(await findAccount({ id }), chapterId);
}

/** Filter for accounts that are still what they were when they were read */
export const stillMember = ({ chapterId, role, platformAdmin }: Pick<Member, "chapterId" | "role" | "platformAdmin">) =>
  (platformAdmin
    ? { platformAdmin }
    : { platformAdmin, memberships: { some: { chapterId, role, active: true } } }) satisfies Prisma.UserWhereInput;

/** Chosen by the person: neither an open invitation nor one from the emergency script */
export const hasOwnPassword = (account: Pick<Account, "password" | "mustChangePassword">) => !!account.password && !account.mustChangePassword;

const isStaffSomewhere = (memberships: Pick<Membership, "role" | "active">[]) =>
  memberships.some(({ role, active }) => active && STAFF_ROLES.includes(role));

/**
 * What the person needs to log in to the chapter; null if they can't, because the
 * membership is inactive or has a role this version doesn't know.
 *
 * The role in the chapter decides. But the account behind it is the same everywhere: for
 * someone who manages actions elsewhere, a link alone never opens it, here neither.
 */
export function loginMethodOf(member: Member): "password" | "link" | null {
  if (!member.active) return null;
  const method = loginMethod(member);
  if (method !== "link") return method;
  return hasOwnPassword(member) && (member.platformAdmin || isStaffSomewhere(member.memberships)) ? "password" : "link";
}

/** Filter for the members that a chapter lists and manages: platform admins are above it */
export const MANAGED_IN_CHAPTER = { user: { platformAdmin: false } } satisfies Prisma.MembershipWhereInput;

/** Experts and admins of the chapter, of all teams or of these */
export function countStaff(db: ChapterDb, teamIds: string[] | null): Promise<number> {
  return db.membership.count({
    where: { ...MANAGED_IN_CHAPTER, role: { in: STAFF_ROLES }, ...(teamIds ? { teams: { some: { teamId: { in: teamIds } } } } : {}) },
  });
}

/**
 * Everything that changes the memberships of an account waits here for whoever else does,
 * so that they don't decide on what is about to change. False if the account is gone.
 */
export async function lockAccount(tx: Prisma.TransactionClient, where: { id: string; email?: string }): Promise<boolean> {
  return (await tx.user.updateMany({ where, data: { updatedAt: new Date() } })).count === 1;
}

interface NewMember {
  firstName: string;
  lastName: string | null;
  email: string;
  role: Role;
  teamIds: string[];
}

/** An account for an address that has none, as a member of the chapter. The person still has to choose a password */
export async function createMember(chapterId: string, { role, teamIds, ...person }: NewMember): Promise<Member> {
  const account = await prisma.user.create({
    data: {
      ...person,
      mustChangePassword: true,
      memberships: { create: { chapterId, role, teams: { create: teamIds.map((teamId) => ({ teamId })) } } },
    },
    include: WITH_MEMBERSHIPS,
  });
  return asStoredMember(account, chapterId)!;
}

/**
 * Makes an existing account a member of another chapter, invited by an admin there. The
 * name they typed is kept with the membership: the account keeps its own.
 */
export async function inviteAccount(chapterId: string, account: Account, { firstName, lastName, role, teamIds }: NewMember): Promise<Member> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockAccount(tx, { id: account.id, email: account.email }))) throw new Error("The account was just deleted");
    await tx.membership.create({
      data: {
        chapterId,
        userId: account.id,
        role,
        invitedFirstName: firstName,
        invitedLastName: lastName,
        teams: { create: teamIds.map((teamId) => ({ teamId })) },
      },
    });
    const updated = await tx.user.update({
      where: { id: account.id },
      // A volunteer elsewhere has none yet and chooses one with the link in the invitation
      data: account.password ? {} : { mustChangePassword: true },
      include: WITH_MEMBERSHIPS,
    });
    return asStoredMember(updated, chapterId)!;
  });
}

/**
 * Someone with an account elsewhere uses it in this chapter, too, as a volunteer. They have
 * shown access to the mailbox and agreed to it. False if they already belong to it.
 */
export async function joinChapter(chapterId: string, { id, email }: Pick<Account, "id" | "email">, consent: ConsentVersion): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockAccount(tx, { id, email }))) return false;
    const { count } = await tx.membership.createMany({ data: { chapterId, userId: id, role: "VOLUNTEER" }, skipDuplicates: true });
    if (count !== 1) return false;
    await tx.user.update({ where: { id }, data: { ...activityFields(), ...consentFields(consent) } });
    return true;
  });
}

/**
 * What remains of the account when someone stops managing actions in a chapter, or the platform:
 * without another chapter where they do, nobody logs in with a password any more. Ends all
 * sessions, because the login may work differently now.
 */
export async function afterDemotion(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const left = await tx.membership.findMany({ where: { userId }, select: { role: true } });
  const staff = left.some(({ role }) => STAFF_ROLES.includes(role));
  await tx.user.update({
    where: { id: userId },
    data: {
      sessionVersion: { increment: 1 },
      // Without staff rights, the 12 months start after which inactive accounts are deleted
      ...(staff ? {} : { password: null, mustChangePassword: false, ...activityFields() }),
    },
  });
}
