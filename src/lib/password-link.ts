import { randomBytes } from "crypto";
import type { User } from "@prisma/client";
import { audit, logServerError } from "./audit";
import { getChapterSettings } from "./chapter-settings";
import { consentFields, type ConsentVersion } from "./consent";
import { prisma } from "./db";
import { sendEmail } from "./email";
import { invitationEmail, passwordChangedEmail, passwordLinkEmail } from "./email-templates";
import { toLocale } from "./language";
import { hashToken, linkWithToken } from "./login-link";
import { INVITATION_DAYS, RESET_LINK_HOURS } from "./login-link-config";
import { isStaff } from "./roles";

/**
 * Links to choose a password: the invitation to a new account, and the reset
 * for someone who forgot theirs. Only an admin can send one, always to the
 * address of the account. Until the person chooses a new password, the old one
 * keeps working.
 */
const HOUR = 60 * 60 * 1000;

type Recipient = Pick<User, "id" | "email" | "firstName" | "locale" | "role" | "sessionVersion" | "mustChangePassword" | "consentAt">;

/** Whoever has never chosen a password gets an invitation, everyone else a reset */
const isInvitation = (user: Pick<User, "mustChangePassword">) => user.mustChangePassword;

/** Creates a token; earlier ones of the account stop working. */
export async function createPasswordToken(user: Recipient): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const lifetime = isInvitation(user) ? INVITATION_DAYS * 24 * HOUR : RESET_LINK_HOURS * HOUR;
  await prisma.passwordToken.deleteMany({ where: { userId: user.id } });
  await prisma.passwordToken.create({
    data: {
      tokenHash: hashToken(token),
      userId: user.id,
      sessionVersion: user.sessionVersion,
      expiresAt: new Date(Date.now() + lifetime),
    },
  });
  return token;
}

/** Tells someone that their password was changed, in case it wasn't them. Never throws. */
export async function sendPasswordChangedNotice(user: Pick<User, "email" | "firstName" | "locale">): Promise<void> {
  try {
    const chapter = await getChapterSettings();
    const mail = passwordChangedEmail(toLocale(user.locale) ?? chapter.defaultLocale, chapter, user.firstName);
    await sendEmail({ chapter, to: user.email, ...mail, type: "ACCOUNT_NOTICE" });
  } catch (error) {
    logServerError("sendPasswordChangedNotice", error);
  }
}

/** Sends the link. False if it could not be sent; never throws, the account exists either way. */
export async function sendPasswordLink(user: Recipient, adminId: string): Promise<boolean> {
  const invitation = isInvitation(user);
  let sent = false;
  try {
    const chapter = await getChapterSettings();
    const locale = toLocale(user.locale) ?? chapter.defaultLocale;
    const link = linkWithToken(locale, "/login/set-password", await createPasswordToken(user));
    // Like the login link: depends on NODE_ENV only, never on the mail settings
    if (process.env.NODE_ENV === "development") console.info(`Password link for ${user.email}: ${link}`);
    const mail = (invitation ? invitationEmail : passwordLinkEmail)(locale, chapter, user.firstName, link);
    sent = await sendEmail({ chapter, to: user.email, ...mail, type: "PASSWORD_LINK" });
  } catch (error) {
    logServerError("sendPasswordLink", error);
  }
  audit("PASSWORD_LINK_SENT", adminId, { userId: user.id, invitation, sent });
  return sent;
}

/** The account a working link belongs to. Changes nothing. */
export async function findPasswordToken(token: string): Promise<Recipient | null> {
  const found = await prisma.passwordToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!found || found.expiresAt <= new Date()) return null;
  const { user } = found;
  return user.active && isStaff(user) && user.sessionVersion === found.sessionVersion ? user : null;
}

/**
 * Uses up the link and sets the password, for someone who has agreed to having
 * an account (`newConsent` or before, the route checks it). Raising the session
 * version ends all sessions, trusted browsers and other links of the account.
 * Of several parallel requests only one gets true.
 */
export async function redeemPasswordToken(
  token: string,
  user: Recipient,
  passwordHash: string,
  newConsent: ConsentVersion | null
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count: redeemed } = await tx.passwordToken.deleteMany({
      where: { tokenHash: hashToken(token), userId: user.id, expiresAt: { gt: new Date() } },
    });
    if (redeemed !== 1) return false;
    // Again with the conditions of findPasswordToken, in case an admin just changed the account
    const { count: updated } = await tx.user.updateMany({
      where: { id: user.id, role: user.role, active: true, sessionVersion: user.sessionVersion },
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
