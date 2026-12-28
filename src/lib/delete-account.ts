import type { Prisma } from "@prisma/client";
import { ANONYMOUS_DOMAIN, ANONYMOUS_NAME } from "./anonymize";
import { prisma } from "./db";

/**
 * Deletes an account. Without created actions it is really deleted. If the
 * person created actions, these point to them; then name, contact details,
 * password and consent are removed, teams too, and the account is deactivated
 * (GDPR: personal data gone, actions stay). Open login links to the address end.
 *
 * With `onlyIf`, an account that doesn't meet these conditions stays untouched.
 * They are part of the statement that deletes, so a change at the last moment
 * (a new role, a login) counts.
 */
export async function deleteAccount(
  id: string,
  onlyIf: Prisma.UserWhereInput = {}
): Promise<"deleted" | "anonymized" | "notFound" | "conditionNotMet"> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { email: true, _count: { select: { actions: true } } },
  });
  if (!user) return "notFound";

  const where = { ...onlyIf, id };
  const anonymize = user._count.actions > 0;

  return prisma.$transaction(async (tx) => {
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
            // Without a password, staff can't log in
            password: null,
            role: "EXPERT",
            platformAdmin: false,
            active: false,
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

    if (anonymize) {
      await tx.userTeam.deleteMany({ where: { userId: id } });
      await tx.passwordToken.deleteMany({ where: { userId: id } });
    }
    await tx.loginToken.deleteMany({ where: { email: user.email } });
    return anonymize ? "anonymized" : "deleted";
  });
}
