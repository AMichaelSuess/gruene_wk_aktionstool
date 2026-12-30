import type { ChapterDb } from "./chapter-db";
import { unsubscribedStatus } from "./email-log";
import { isMissingRow } from "./prisma-errors";
import { log } from "./log";

/**
 * Withdraws a signup: with the token from the unsubscribe link, or by ID
 * together with the address of the logged-in person. False if there is none.
 *
 * The log entry tells the contact about it in the daily summary.
 */
export async function unsubscribe(db: ChapterDb, where: { cancelToken: string } | { id: string; email: string }): Promise<boolean> {
  const signup = await db.signup.findUnique({
    where,
    select: { actionId: true, firstName: true, lastName: true, email: true },
  });
  if (!signup) return false;

  try {
    await db.signup.delete({ where });
  } catch (error) {
    // A parallel request was faster and has written the log entry
    if (isMissingRow(error)) return false;
    throw error;
  }

  await db.emailLog.create({
    data: {
      chapterId: db.chapterId,
      type: "UNSUBSCRIBE",
      recipientEmail: signup.email,
      actionId: signup.actionId,
      status: unsubscribedStatus(signup.firstName, signup.lastName),
    },
  });
  log.info("SIGNUP_WITHDRAWN", { chapterId: db.chapterId });
  return true;
}
