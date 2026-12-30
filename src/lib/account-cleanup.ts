import { createHmac, timingSafeEqual } from "crypto";
import type { Prisma } from "@prisma/client";
import { subMonths } from "date-fns/subMonths";
import { DELETION_NOTICE_DAYS, DELETION_REMINDER_DAYS, INACTIVE_MONTHS } from "./account-cleanup-config";
import { todayInBerlin } from "./action-time";
import type { ChapterInfo } from "./chapter";
import { prisma } from "./db";
import type { Locale } from "@/i18n/locales";
import { linkWithToken } from "./login-link";

/**
 * Volunteer accounts nobody uses anymore: after 12 months without a login the
 * person gets a notice, 30 days later the account is deleted. A reminder goes
 * out 7 days before. The job is src/app/api/cron/cleanup-accounts/route.ts.
 */

/** What "Konto behalten" and every login write: the 12 months start again */
export const activityFields = () => ({
  lastActiveAt: new Date(),
  deletionNoticeSentAt: null,
  deletionReminderSentAt: null,
});

/** A volunteer in every chapter they belong to, and deactivated in none. Platform admins may be one, too */
export const ONLY_VOLUNTEER = {
  platformAdmin: false,
  memberships: { some: {}, every: { role: "VOLUNTEER", active: true } },
} satisfies Prisma.UserWhereInput;

/**
 * Accounts due for a notice. Never staff, and no accounts an admin has
 * deactivated: deleting one would allow the person to create a new one.
 */
export function inactiveAccountWhere(now: Date) {
  const cutoff = subMonths(now, INACTIVE_MONTHS);
  return {
    ...ONLY_VOLUNTEER,
    // Without a recorded login, the age of the account counts
    OR: [{ lastActiveAt: { lte: cutoff } }, { lastActiveAt: null, createdAt: { lte: cutoff } }],
  } satisfies Prisma.UserWhereInput;
}

/** Calendar day in Berlin some days after a point in time, as "YYYY-MM-DD" */
function berlinDayAfter(from: Date, days: number): string {
  const day = new Date(`${todayInBerlin(from)}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/**
 * The day an account is deleted: 30 days after the notice, but never less than
 * 7 days after the reminder, in case that one was late.
 */
export function deletionDay(noticeSentAt: Date, reminderSentAt?: Date): string {
  const day = berlinDayAfter(noticeSentAt, DELETION_NOTICE_DAYS);
  const afterReminder = reminderSentAt ? berlinDayAfter(reminderSentAt, DELETION_REMINDER_DAYS) : "";
  return day > afterReminder ? day : afterReminder;
}

export function isReminderDue(noticeSentAt: Date, now: Date): boolean {
  return todayInBerlin(now) >= berlinDayAfter(noticeSentAt, DELETION_NOTICE_DAYS - DELETION_REMINDER_DAYS);
}

/** Nothing is deleted before the reminder was sent */
export function isDeletionDue(noticeSentAt: Date, reminderSentAt: Date | null, now: Date): boolean {
  return reminderSentAt !== null && todayInBerlin(now) >= deletionDay(noticeSentAt, reminderSentAt);
}

function signature(payload: string): Buffer {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET is missing");
  // The prefix keeps the signature from being valid for anything else signed with the secret
  return createHmac("sha256", secret).update(`keep-account:${payload}`).digest();
}

/**
 * Link "Konto behalten" in both emails. It belongs to one notice and stops
 * working when that is cleared. It can only keep the account, never log in.
 */
export function keepAccountLink(chapter: Pick<ChapterInfo, "origin">, locale: Locale, userId: string, noticeSentAt: Date): string {
  const payload = `${userId}.${noticeSentAt.getTime()}`;
  return linkWithToken(chapter, locale, "/login/keep-account", `${payload}.${signature(payload).toString("base64url")}`);
}

/** Keeps the account the link was sent to and returns its ID; null if the link no longer works. */
export async function keepAccount(token: string): Promise<string | null> {
  const match = /^(([\w-]+)\.(\d{1,15}))\.([\w-]+)$/.exec(token);
  if (!match) return null;
  const [, payload, id, noticeSentAt, sent] = match;
  const expected = signature(payload);
  const actual = Buffer.from(sent, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  const { count } = await prisma.user.updateMany({
    where: { id, ...ONLY_VOLUNTEER, deletionNoticeSentAt: new Date(Number(noticeSentAt)) },
    data: activityFields(),
  });
  return count === 1 ? id : null;
}
