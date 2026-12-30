import { NextRequest, NextResponse } from "next/server";
import { chapterDb, type ChapterDb } from "@/lib/chapter-db";
import { prisma } from "@/lib/db";
import { isCronAuthorized } from "@/lib/cron-auth";
import { jobStatus, logJobFinished, sum } from "@/lib/cron-guard";
import { logServerError } from "@/lib/audit";
import { apiError } from "@/lib/api-response";

const EMAIL_LOG_RETENTION_DAYS = 7;

function computeDeletionThreshold(date: Date, endTime: string): Date {
  const parts = endTime.split(":");
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);

  if (isNaN(hours) || isNaN(minutes)) {
    throw new Error(`Invalid end time format: ${endTime}`);
  }

  const end = new Date(date);
  end.setUTCHours(hours, minutes, 0, 0);
  return new Date(end.getTime() + 72 * 60 * 60 * 1000);
}

export async function POST(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return apiError("unauthorized", 401);
  }

  const now = new Date();
  const results: Awaited<ReturnType<typeof cleanUp>>[] = [];
  const failedChapters: string[] = [];
  // Every chapter, whatever its status: the deadline also counts for one that is archived
  for (const { id } of await prisma.chapter.findMany({ select: { id: true } })) {
    try {
      results.push(await cleanUp(chapterDb(id), now));
    } catch (error) {
      logServerError("POST /api/cron/cleanup-signups", error, { chapterId: id });
      failedChapters.push(id);
    }
  }

  // Unused links hold an email address and are worthless once expired
  const expired = { where: { expiresAt: { lt: now } } };
  const { count: loginTokensDeleted } = await prisma.loginToken.deleteMany(expired);
  await prisma.passwordToken.deleteMany(expired);
  await prisma.accountToken.deleteMany(expired);

  const processed = sum(results.map((result) => result.processed));
  const deleted = sum(results.map((result) => result.deleted));
  const emailLogsDeleted = sum(results.map((result) => result.emailLogsDeleted));
  const errors = results.flatMap((result) => result.errors);
  logJobFinished("cleanup-signups", now, {
    actions: processed,
    signupsDeleted: deleted,
    emailLogsDeleted,
    loginTokensDeleted,
    actionsFailed: errors.length,
    chaptersFailed: failedChapters.length,
  });
  return NextResponse.json(
    {
      message: `Cleaned up ${processed} actions, deleted ${deleted} signups, ${emailLogsDeleted} email log entries and ${loginTokensDeleted} login links`,
      processed,
      deleted,
      emailLogsDeleted,
      loginTokensDeleted,
      errors,
      failedChapters,
    },
    jobStatus(failedChapters)
  );
}

async function cleanUp(db: ChapterDb, now: Date) {
  const actionsToClean = await db.action.findMany({
    // Actions that were already cleaned up are included too: a registration
    // that arrived later must not stay forever.
    where: {
      signups: { some: {} },
    },
    select: {
      id: true,
      date: true,
      endTime: true,
      districtId: true,
      statistic: { select: { id: true } },
      teams: { select: { teamId: true } },
      _count: { select: { signups: true } },
    },
  });

  const eligible = actionsToClean.filter((a) => {
    try {
      return computeDeletionThreshold(a.date, a.endTime) <= now;
    } catch (error) {
      // Its signups are never deleted until somebody corrects the time
      logServerError("POST /api/cron/cleanup-signups", error, { chapterId: db.chapterId, actionId: a.id });
      return false;
    }
  });

  let processed = 0;
  let deleted = 0;
  const errors: string[] = [];

  for (const action of eligible) {
    try {
      await db.$transaction(async (tx) => {
        const count = await tx.signup.count({ where: { actionId: action.id } });

        if (action.statistic) {
          await tx.actionStatistic.update({
            where: { id: action.statistic.id },
            data: { signupCount: { increment: count } },
          });
        } else {
          await tx.actionStatistic.create({
            data: {
              chapterId: db.chapterId,
              actionId: action.id,
              signupCount: count,
              actionDate: action.date,
              districtId: action.districtId,
              teams: { create: action.teams.map(({ teamId }) => ({ teamId })) },
            },
          });
        }

        await tx.signup.deleteMany({ where: { actionId: action.id } });
        await tx.emailLog.deleteMany({ where: { actionId: action.id } });
      });

      processed++;
      deleted += action._count.signups;
    } catch (error) {
      logServerError("POST /api/cron/cleanup-signups", error, { chapterId: db.chapterId, actionId: action.id });
      errors.push(action.id);
    }
  }

  // Send logs hold recipients' email addresses (and names for UNSUBSCRIBE), and
  // confirmation logs carry no actionId, so they are deleted by age as well.
  // The daily summary only reads today's logs, so 7 days is enough.
  const emailLogCutoff = new Date(now.getTime() - EMAIL_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const { count: emailLogsDeleted } = await db.emailLog.deleteMany({
    where: { sentAt: { lt: emailLogCutoff } },
  });

  return { processed, deleted, emailLogsDeleted, errors };
}
