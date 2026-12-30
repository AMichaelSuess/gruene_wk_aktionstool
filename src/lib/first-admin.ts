/**
 * The first admin of a new server, from ADMIN_EMAIL: an admin of the first chapter and platform
 * admin, invited by email like everyone else. As soon as any admin has a password, this does
 * nothing any more, whatever the variable says.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { FIRST_CHAPTER_ID } from "./first-chapter";
import { log } from "./log";
import { asMember, WITH_MEMBERSHIPS } from "./members";
import { sendPasswordLink } from "./password-link";
import { isUniqueViolation } from "./prisma-errors";
import { firstAdminSchema } from "./validators";

const SOMEONE_CAN_LOG_IN = {
  password: { not: null },
  OR: [{ platformAdmin: true }, { memberships: { some: { role: "ADMIN" } } }],
} satisfies Prisma.UserWhereInput;

/** Only this file creates platform admins without a password: prisma/platform-admin.ts requires one */
const INVITED = { platformAdmin: true, password: null } satisfies Prisma.UserWhereInput;

/**
 * Runs at every start. Until the first admin has chosen a password, each one sends the
 * invitation again, to the address the variable has now: that repairs a lost email, an
 * expired link and a mistyped address.
 */
export async function inviteFirstAdmin(env: Record<string, string | undefined>): Promise<void> {
  if ((await prisma.user.count({ where: SOMEONE_CAN_LOG_IN })) > 0) return;
  const parsed = firstAdminSchema.safeParse(env.ADMIN_EMAIL);
  if (!parsed.success) {
    log.warn("CONFIGURATION", { note: "There is no admin yet: set ADMIN_EMAIL to an email address and restart" });
    return;
  }

  const member = await firstAdmin(parsed.data);
  if (!member) {
    log.warn("CONFIGURATION", { note: "The address in ADMIN_EMAIL has an account that is no admin: delete it in the app or use another address, then restart" });
    return;
  }
  const sent = await sendPasswordLink(member, null);
  if (sent) log.info("CONFIGURATION", { note: "The first admin was invited by email, to the address in ADMIN_EMAIL" });
  else log.warn("CONFIGURATION", { note: "The invitation of the first admin could not be sent: check the mail server and restart, or run login-link with --reset-password" });
}

/** Created, or with a corrected address. Null if somebody else has the address */
async function firstAdmin(email: string) {
  try {
    const invited = await prisma.user.findFirst({ where: INVITED, include: WITH_MEMBERSHIPS });
    if (invited?.email === email) return asMember(invited, FIRST_CHAPTER_ID);
    const account = invited
      ? // Links sent to the old address stop working with the session version
        await prisma.user.update({ where: { id: invited.id, ...INVITED }, data: { email, sessionVersion: { increment: 1 } }, include: WITH_MEMBERSHIPS })
      : await prisma.user.create({
          data: {
            email,
            // Until they enter theirs under "Mein Konto"
            firstName: "Admin",
            mustChangePassword: true,
            platformAdmin: true,
            memberships: { create: { chapterId: FIRST_CHAPTER_ID, role: "ADMIN" } },
          },
          include: WITH_MEMBERSHIPS,
        });
    return asMember(account, FIRST_CHAPTER_ID);
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}
