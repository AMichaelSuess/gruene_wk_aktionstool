import { hasStarted } from "./action-time";
import type { ChapterDb } from "./chapter-db";

/**
 * A signup belongs to the account with the same email address. The address
 * comes from the database, never from the request or the session: every login
 * has shown access to this mailbox. Both sides are stored in lower case, so
 * they are compared exactly (a case-insensitive comparison would treat "_" in
 * an address as a wildcard).
 */
export async function ownEmail(db: ChapterDb, userId: string): Promise<string | null> {
  const membership = await db.membership.findUnique({
    where: { chapterId_userId: { chapterId: db.chapterId, userId } },
    select: { active: true, user: { select: { email: true } } },
  });
  return membership?.active ? membership.user.email : null;
}

/** Signups of this address, upcoming ones first, then the past ones, latest first */
export async function signupsOf(db: ChapterDb, email: string) {
  const signups = await db.signup.findMany({
    where: { email },
    // Never the cancelToken: whoever has it can unsubscribe without logging in
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      signalName: true,
      action: {
        select: {
          id: true,
          title: true,
          description: true,
          date: true,
          startTime: true,
          endTime: true,
          address: true,
          status: true,
          contactName: true,
          contactEmail: true,
          contactPhone: true,
        },
      },
    },
    orderBy: [{ action: { date: "asc" } }, { action: { startTime: "asc" } }],
  });
  const all = signups.map((signup) => ({ ...signup, started: hasStarted(signup.action) }));
  return [...all.filter((s) => !s.started), ...all.filter((s) => s.started).reverse()];
}
