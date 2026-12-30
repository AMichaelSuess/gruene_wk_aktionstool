import { NextRequest, NextResponse } from "next/server";
import type { User } from "@prisma/client";
import {
  ONLY_VOLUNTEER,
  deletionDay,
  inactiveAccountWhere,
  isDeletionDue,
  isReminderDue,
  keepAccountLink,
} from "@/lib/account-cleanup";
import { apiError } from "@/lib/api-response";
import { audit, logServerError } from "@/lib/audit";
import { isCronAuthorized } from "@/lib/cron-auth";
import { createPause, createRunGuard, logJobFinished } from "@/lib/cron-guard";
import type { ChapterInfo } from "@/lib/chapter";
import { openedChapters } from "@/lib/chapter-settings";
import { prisma } from "@/lib/db";
import { deleteAccount } from "@/lib/delete-account";
import { toLocale } from "@/lib/language";
import { sendEmail } from "@/lib/email";
import { accountDeletionEmail } from "@/lib/email-templates";

const runExclusive = createRunGuard("cleanup-accounts");

/**
 * POST, daily: volunteer accounts nobody uses anymore. First a notice, then a
 * reminder, then deletion (deadlines: src/lib/account-cleanup.ts). Every step
 * needs the one before: without a sent notice and reminder nothing is deleted.
 * Signups are not affected, they have their own rule (cleanup-signups).
 *
 * An account counts once, whatever the number of its chapters: the emails come from
 * the one the person has belonged to for the longest time, an archived one only if there
 * is no other. The link "Konto behalten" works there, too.
 */
export async function POST(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return apiError("unauthorized", 401);
  }

  const run = await runExclusive(cleanUp);
  if (!run.ran) {
    return apiError("alreadyRunning", 409);
  }
  return run.result;
}

type Account = Pick<User, "id" | "email" | "firstName" | "locale" | "lastActiveAt" | "deletionNoticeSentAt" | "deletionReminderSentAt"> & {
  memberships: { chapterId: string }[];
};

/**
 * The account exactly as this run has read it. Any activity since then changes
 * one of the times, and nothing matches.
 */
const unchanged = ({ lastActiveAt, deletionNoticeSentAt, deletionReminderSentAt }: Account) => ({
  ...ONLY_VOLUNTEER,
  lastActiveAt,
  deletionNoticeSentAt,
  deletionReminderSentAt,
});

async function cleanUp() {
  const now = new Date();
  const result = { notices: 0, reminders: 0, deleted: 0, failed: 0 };

  const chapters = new Map((await openedChapters()).map((chapter) => [chapter.id, chapter]));
  const accounts: Account[] = await prisma.user.findMany({
    where: inactiveAccountWhere(now),
    select: {
      id: true,
      email: true,
      firstName: true,
      locale: true,
      lastActiveAt: true,
      deletionNoticeSentAt: true,
      deletionReminderSentAt: true,
      memberships: { select: { chapterId: true }, orderBy: { createdAt: "asc" } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Deletions first: the emails below take a while
  const toNotify: Account[] = [];
  for (const account of accounts) {
    const { id, deletionNoticeSentAt: notice, deletionReminderSentAt: reminder } = account;
    if (!notice || !reminder) {
      if (!notice || isReminderDue(notice, now)) toNotify.push(account);
      continue;
    }
    if (!isDeletionDue(notice, reminder, now)) continue;
    try {
      const outcome = await deleteAccount(id, unchanged(account));
      if (outcome === "deleted" || outcome === "anonymized") {
        result.deleted++;
        audit("USER_DELETED", null, { chapterId: null, userId: id, anonymized: outcome === "anonymized", inactive: true });
      }
    } catch (error) {
      result.failed++;
      logServerError("POST /api/cron/cleanup-accounts", error, { userId: id });
    }
  }

  const pause = createPause();
  for (const account of toNotify) {
    const mine = account.memberships.map(({ chapterId }) => chapters.get(chapterId)).filter((found) => found !== undefined);
    const chapter = mine.find(({ archived }) => !archived) ?? mine.at(0);
    if (!chapter) continue;
    await pause();
    try {
      const kind = account.deletionNoticeSentAt ? "reminders" : "notices";
      if (await notify(chapter, account, kind)) result[kind]++;
      else result.failed++;
    } catch (error) {
      result.failed++;
      logServerError("POST /api/cron/cleanup-accounts", error, { userId: account.id });
    }
  }

  logJobFinished("cleanup-accounts", now, result);
  return NextResponse.json(result);
}

/**
 * Sends the notice or the reminder. The deadline starts only after the mail
 * server took the email; otherwise the next run tries again.
 */
async function notify(chapter: ChapterInfo, account: Account, kind: "notices" | "reminders"): Promise<boolean> {
  // Someone may have logged in while the emails before this one were sent
  const where = { id: account.id, ...unchanged(account) };
  if ((await prisma.user.count({ where })) === 0) return true;

  const sentAt = new Date();
  const notice = account.deletionNoticeSentAt ?? sentAt;
  const locale = toLocale(account.locale) ?? chapter.defaultLocale;
  const mail = accountDeletionEmail(locale, chapter, {
    firstName: account.firstName,
    day: deletionDay(notice, kind === "reminders" ? sentAt : undefined),
    link: keepAccountLink(chapter, locale, account.id, notice),
    reminder: kind === "reminders",
  });
  if (!(await sendEmail({ chapter, to: account.email, ...mail, type: "ACCOUNT_DELETION_NOTICE" }))) return false;

  await prisma.user.updateMany({
    where,
    data: kind === "reminders" ? { deletionReminderSentAt: sentAt } : { deletionNoticeSentAt: sentAt },
  });
  audit("ACCOUNT_DELETION_NOTICE_SENT", null, { chapterId: chapter.id, userId: account.id, reminder: kind === "reminders" });
  return true;
}
