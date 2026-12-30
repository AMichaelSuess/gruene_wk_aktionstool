import type { Prisma } from "@prisma/client";
import { ANONYMOUS_DOMAIN, ANONYMOUS_NAME } from "./anonymize";
import { prisma } from "./db";
import { afterDemotion, lockAccount } from "./members";
import { STAFF_ROLES } from "./roles";

type Outcome = "deleted" | "anonymized" | "notFound" | "conditionNotMet";

/**
 * Deletes an account with all of its memberships. Without created actions it is
 * really deleted. If the person created actions, these point to them; then name,
 * contact details, password and consent are removed, and without a membership nobody
 * logs in (GDPR: personal data gone, actions stay). Open login links to the address end.
 *
 * With `onlyIf`, an account that doesn't meet these conditions stays untouched.
 * They are part of the statement that deletes, so a change at the last moment
 * (a new role, a login) counts.
 */
export async function deleteAccount(id: string, onlyIf: Prisma.UserWhereInput = {}): Promise<Outcome> {
  return prisma.$transaction((tx) => deleteWithin(tx, id, onlyIf));
}

async function deleteWithin(tx: Prisma.TransactionClient, id: string, onlyIf: Prisma.UserWhereInput): Promise<Outcome> {
  // Until the end of the transaction, nobody can add a membership or create an action
  if (!(await lockAccount(tx, { id }))) return "notFound";
  const user = await tx.user.findUnique({
    where: { id },
    select: { email: true, _count: { select: { actions: true } } },
  });
  if (!user) return "notFound";

  const where = { ...onlyIf, id };
  const anonymize = user._count.actions > 0;
  const { count } = anonymize
    ? await tx.user.updateMany({
        where,
        data: {
          firstName: ANONYMOUS_NAME,
          lastName: null,
          phone: null,
          signalName: null,
          locale: null,
          email: `${id}${ANONYMOUS_DOMAIN}`,
          password: null,
          mustChangePassword: false,
          platformAdmin: false,
          consentAt: null,
          consentVersion: null,
          lastActiveAt: null,
          deletionNoticeSentAt: null,
          deletionReminderSentAt: null,
          sessionVersion: { increment: 1 },
        },
      })
    : await tx.user.deleteMany({ where });
  if (count !== 1) return "conditionNotMet";

  // Teams and links to choose a password go with them
  if (anonymize) await tx.membership.deleteMany({ where: { userId: id } });
  await tx.loginToken.deleteMany({ where: { email: user.email } });
  return anonymize ? "anonymized" : "deleted";
}

/**
 * Takes someone out of a chapter, together with their teams there. An account that
 * belongs to no other chapter is deleted, unless it is that of a platform admin, who needs none.
 */
export async function endMembership(chapterId: string, userId: string, onlyIf: Prisma.MembershipWhereInput = {}): Promise<"ended" | Outcome> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockAccount(tx, { id: userId }))) return "notFound";
    const membership = await tx.membership.findUnique({
      where: { ...onlyIf, chapterId_userId: { chapterId, userId } },
      select: { role: true, user: { select: { email: true, platformAdmin: true } } },
    });
    if (!membership) return "conditionNotMet";
    const { platformAdmin, email } = membership.user;
    if (!platformAdmin && (await tx.membership.count({ where: { userId } })) === 1) return deleteWithin(tx, userId, {});

    await tx.membership.delete({ where: { chapterId_userId: { chapterId, userId } } });
    await tx.loginToken.deleteMany({ where: { chapterId, email } });
    if (!platformAdmin && STAFF_ROLES.includes(membership.role)) await afterDemotion(tx, userId);
    return "ended";
  });
}
