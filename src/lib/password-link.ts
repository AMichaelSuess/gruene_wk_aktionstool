import { randomBytes } from "crypto";
import type { Account, Member } from "./members";
import { asMember, hasOwnPassword, stillMember, WITH_MEMBERSHIPS } from "./members";
import { audit, logServerError } from "./audit";
import { getChapterSettings } from "./chapter-settings";
import { consentFields, type ConsentVersion } from "./consent";
import { prisma } from "./db";
import { sendEmail } from "./email";
import { invitationEmail, membershipEmail, passwordChangedEmail, passwordLinkEmail } from "./email-templates";
import { toLocale } from "./language";
import { hashToken, linkWithToken } from "./login-link";
import { INVITATION_DAYS, RESET_LINK_HOURS } from "./login-link-config";
import { isStaff } from "./roles";
import { showInDevelopment } from "./log";

/**
 * Links to choose a password: the invitation to a new account, and the reset
 * for someone who forgot theirs. Only an admin can send one, always to the
 * address of the account. Until the person chooses a new password, the old one
 * keeps working.
 */
const HOUR = 60 * 60 * 1000;

/** Whoever has never chosen a password gets an invitation, everyone else a reset */
const isInvitation = (user: Pick<Account, "mustChangePassword">) => user.mustChangePassword;

/** Creates a token; earlier ones of the account in this chapter stop working. */
export async function createPasswordToken(user: Member): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const lifetime = isInvitation(user) ? INVITATION_DAYS * 24 * HOUR : RESET_LINK_HOURS * HOUR;
  const { chapterId, id: userId } = user;
  await prisma.passwordToken.deleteMany({ where: { chapterId, userId } });
  await prisma.passwordToken.create({
    data: {
      tokenHash: hashToken(token),
      chapterId,
      userId,
      sessionVersion: user.sessionVersion,
      expiresAt: new Date(Date.now() + lifetime),
    },
  });
  return token;
}

/** Tells someone that their password was changed, in case it wasn't them. Never throws. */
export async function sendPasswordChangedNotice(user: Pick<Account, "email" | "firstName" | "locale">): Promise<void> {
  try {
    const chapter = await getChapterSettings();
    const mail = passwordChangedEmail(toLocale(user.locale) ?? chapter.defaultLocale, chapter, user.firstName);
    await sendEmail({ chapter, to: user.email, ...mail, type: "ACCOUNT_NOTICE" });
  } catch (error) {
    logServerError("sendPasswordChangedNotice", error);
  }
}

/**
 * Someone is now an expert or admin of the chapter. They get a link to choose a
 * password; whoever already has one from another chapter learns that it works here, too.
 * The admin can't tell the two apart. Answers like sendPasswordLink().
 */
export async function sendInvitation(user: Member, adminId: string): Promise<boolean> {
  if (!hasOwnPassword(user)) return sendPasswordLink(user, adminId);
  let sent = false;
  try {
    // Not always the one of the request: platform admins invite people to other chapters
    const chapter = await getChapterSettings(user.chapterId);
    const mail = membershipEmail(toLocale(user.locale) ?? chapter.defaultLocale, chapter, user.firstName, user.email);
    sent = await sendEmail({ chapter, to: user.email, ...mail, type: "ACCOUNT_NOTICE" });
  } catch (error) {
    logServerError("sendInvitation", error);
  }
  audit("MEMBERSHIP_NOTICE_SENT", adminId, { chapterId: user.chapterId, userId: user.id, sent });
  return sent;
}

/** Sends the link. False if it could not be sent; never throws, the account exists either way. `adminId` is null for the first admin */
export async function sendPasswordLink(user: Member, adminId: string | null): Promise<boolean> {
  const invitation = isInvitation(user);
  let sent = false;
  try {
    const chapter = await getChapterSettings(user.chapterId);
    const locale = toLocale(user.locale) ?? chapter.defaultLocale;
    const link = linkWithToken(chapter, locale, "/login/set-password", await createPasswordToken(user));
    // Like the login link: depends on NODE_ENV only, never on the mail settings
    showInDevelopment(`Password link for ${user.email}: ${link}`);
    const mail = (invitation ? invitationEmail : passwordLinkEmail)(locale, chapter, user.firstName, link);
    sent = await sendEmail({ chapter, to: user.email, ...mail, type: "PASSWORD_LINK" });
  } catch (error) {
    logServerError("sendPasswordLink", error);
  }
  audit("PASSWORD_LINK_SENT", adminId, { chapterId: user.chapterId, userId: user.id, invitation, sent });
  return sent;
}

/** The account a working link belongs to. Changes nothing. */
export async function findPasswordToken(chapterId: string, token: string): Promise<Member | null> {
  const found = await prisma.passwordToken.findUnique({
    where: { chapterId, tokenHash: hashToken(token) },
    include: { membership: { include: { user: { include: WITH_MEMBERSHIPS } } } },
  });
  if (!found || found.expiresAt <= new Date()) return null;
  const user = asMember(found.membership.user, chapterId);
  return user?.active && isStaff(user) && user.sessionVersion === found.sessionVersion ? user : null;
}

/**
 * Uses up the link and sets the password, for someone who has agreed to having
 * an account (`newConsent` or before, the route checks it). Raising the session
 * version ends all sessions, trusted browsers and other links of the account.
 * Of several parallel requests only one gets true.
 */
export async function redeemPasswordToken(
  token: string,
  user: Member,
  passwordHash: string,
  newConsent: ConsentVersion | null
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count: redeemed } = await tx.passwordToken.deleteMany({
      where: { chapterId: user.chapterId, tokenHash: hashToken(token), userId: user.id, expiresAt: { gt: new Date() } },
    });
    if (redeemed !== 1) return false;
    // Again with the conditions of findPasswordToken, in case an admin just changed the account
    const { count: updated } = await tx.user.updateMany({
      where: { id: user.id, sessionVersion: user.sessionVersion, ...stillMember(user) },
      data: {
        password: passwordHash,
        mustChangePassword: false,
        sessionVersion: { increment: 1 },
        ...(newConsent ? consentFields(newConsent) : {}),
      },
    });
    return updated === 1;
  });
}
