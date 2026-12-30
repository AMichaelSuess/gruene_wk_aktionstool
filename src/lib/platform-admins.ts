/**
 * Platform admins manage all chapters and are admins of each, without a membership. The right
 * belongs to the account: nothing that happens in a chapter gives it or takes it away. Only
 * prisma/platform-admin.ts does, on the server. In the app, the user list shows them and nothing more.
 *
 * Memberships from before stay stored and count again when the right ends.
 */
import type { Locale } from "@/i18n/locales";
import { audit } from "./audit";
import type { ChapterInfo } from "./chapter";
import { liveChapters } from "./chapter-settings";
import { prisma } from "./db";
import { deleteAccount } from "./delete-account";
import { sendEmail } from "./email";
import { emailChangedEmail, platformAdminsEmail, type PlatformAdminsChange } from "./email-templates";
import { toLocale } from "./language";
import { afterDemotion, findAccount, hasOwnPassword, lockAccount } from "./members";
import { fullName } from "./person-name";
import { isUniqueViolation } from "./prisma-errors";

/** As the user list of every chapter shows them: as its admins, whatever memberships they have */
export async function listPlatformAdmins() {
  const admins = await prisma.user.findMany({
    where: { platformAdmin: true },
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  return admins.map((admin) => ({ id: admin.id, name: fullName(admin), email: admin.email, role: "ADMIN" as const, active: true, platformAdmin: true, teams: [] }));
}

/** Why a change is refused, for whoever runs the script */
export class NotPossible extends Error {}

const languageOf = (user: { locale: Parameters<typeof toLocale>[0] }, chapter: ChapterInfo): Locale => toLocale(user.locale) ?? chapter.defaultLocale;

/** The emails are in the name of a chapter; without a live one there are none */
const sender = async () => (await liveChapters()).at(0);

/** Tells all others, so that nobody becomes one unnoticed. Returns how many emails were sent, of how many */
async function notifyOthers(change: PlatformAdminsChange, person: { id: string; firstName: string; lastName: string | null; email: string }) {
  audit("PLATFORM_ADMINS_CHANGED", null, { chapterId: null, userId: person.id, change });
  const others = await prisma.user.findMany({ where: { platformAdmin: true, id: { not: person.id } }, select: { email: true, firstName: true, locale: true } });
  const chapter = await sender();
  let sent = 0;
  for (const other of chapter ? others : []) {
    const mail = platformAdminsEmail(languageOf(other, chapter!), chapter!, other.firstName, { change, name: fullName(person), email: person.email });
    if (await sendEmail({ chapter: chapter!, to: other.email, ...mail, type: "ACCOUNT_NOTICE" })) sent++;
  }
  return { sent, of: others.length };
}

async function findPlatformAdmin(email: string) {
  const account = await findAccount({ email });
  if (!account?.platformAdmin) throw new NotPossible(`${email} is not a platform admin`);
  return account;
}

/** Someone who already logs in with a password, so nothing has to be sent to them */
export async function addPlatformAdmin(email: string) {
  const account = await findAccount({ email });
  if (!account) throw new NotPossible(`No account with the address ${email}. Invite them as an admin of any chapter first`);
  if (account.platformAdmin) throw new NotPossible(`${email} is already a platform admin`);
  if (!hasOwnPassword(account)) throw new NotPossible(`${email} has not chosen a password yet. Invite them as an admin of any chapter first`);
  if (!account.memberships.some(({ active }) => active)) throw new NotPossible(`The account ${email} is inactive`);
  await prisma.$transaction(async (tx) => {
    if (!(await lockAccount(tx, { id: account.id, email }))) throw new NotPossible("The account has just changed, try again");
    await tx.user.update({ where: { id: account.id }, data: { platformAdmin: true } });
    // Like every admin, they have access to all teams and belong to none
    await tx.userTeam.deleteMany({ where: { userId: account.id } });
  });
  return notifyOthers("added", account);
}

/** They are again what they are in their chapters. Without any, the account is deleted, if `mayDelete` */
export async function removePlatformAdmin(email: string, mayDelete: boolean) {
  const account = await findPlatformAdmin(email);
  if ((await prisma.user.count({ where: { platformAdmin: true } })) === 1) throw new NotPossible(`${email} is the last platform admin, add another one first`);
  const deleted = account.memberships.length === 0;
  if (deleted && !mayDelete) throw new NotPossible(`${email} belongs to no chapter, so the account would be deleted. Add --delete-account to do that`);
  if (deleted) {
    await deleteAccount(account.id, { platformAdmin: true });
  } else {
    await prisma.$transaction(async (tx) => {
      if (!(await lockAccount(tx, { id: account.id, email }))) throw new NotPossible("The account has just changed, try again");
      await tx.user.update({ where: { id: account.id }, data: { platformAdmin: false } });
      await afterDemotion(tx, account.id);
    });
  }
  return { deleted, ...(await notifyOthers("removed", account)) };
}

/** No admin of a chapter can do this for them, otherwise they could take over the account */
export async function changePlatformAdminAddress(email: string, newEmail: string) {
  const account = await findPlatformAdmin(email);
  try {
    await prisma.user.update({ where: { id: account.id, email }, data: { email: newEmail, sessionVersion: { increment: 1 } } });
  } catch (error) {
    throw isUniqueViolation(error) ? new NotPossible(`There is already an account with the address ${newEmail}`) : error;
  }
  const chapter = await sender();
  if (chapter) await sendEmail({ chapter, to: email, ...emailChangedEmail(languageOf(account, chapter), chapter, account.firstName), type: "ACCOUNT_NOTICE" });
  return notifyOthers("newAddress", { ...account, email: newEmail });
}
