import type { Prisma } from "@prisma/client";
import { fullName } from "./person-name";

/** What adminUser() needs: the teams and the number of actions in this chapter */
export const accountDetails = (chapterId: string) =>
  ({
    teams: { where: { chapterId }, include: { team: true } },
    _count: { select: { actions: { where: { chapterId } } } },
  }) satisfies Prisma.UserInclude;

type UserWithDetails = Prisma.UserGetPayload<{ include: ReturnType<typeof accountDetails> }>;

/**
 * An account as admins see it: without the password hash, the contact details
 * people store for the signup form, and what only the app itself needs (when
 * someone was last active or gave their consent).
 */
export function adminUser({
  password: _password,
  phone: _phone,
  signalName: _signalName,
  locale: _locale,
  lastActiveAt: _lastActiveAt,
  consentAt: _consentAt,
  consentVersion: _consentVersion,
  deletionNoticeSentAt: _deletionNoticeSentAt,
  deletionReminderSentAt: _deletionReminderSentAt,
  ...user
}: UserWithDetails) {
  return { ...user, name: fullName(user), teams: user.teams.map((ut) => ut.team) };
}
