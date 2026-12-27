import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { unsubscribedStatus } from "./email-log";

/**
 * Withdraws a signup: with the token from the unsubscribe link, or by ID
 * together with the address of the logged-in person. False if there is none.
 *
 * The log entry tells the contact about it in the daily summary.
 */
export async function unsubscribe(where: { cancelToken: string } | { id: string; email: string }): Promise<boolean> {
  const signup = await prisma.signup.findUnique({
    where,
    select: { actionId: true, firstName: true, lastName: true, email: true },
  });
  if (!signup) return false;

  try {
    await prisma.signup.delete({ where });
  } catch (error) {
    // A parallel request was faster and has written the log entry
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return false;
    throw error;
  }

  await prisma.emailLog.create({
    data: {
      type: "UNSUBSCRIBE",
      recipientEmail: signup.email,
      actionId: signup.actionId,
      status: unsubscribedStatus(signup.firstName, signup.lastName),
    },
  });
  return true;
}
