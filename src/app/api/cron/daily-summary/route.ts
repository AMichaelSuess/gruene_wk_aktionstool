import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { alreadyNotified, createRunGuard, forEachChapter, jobStatus, logJobFinished, sum, type ChapterRun } from "@/lib/cron-guard";
import { sendEmail } from "@/lib/email";
import { unsubscribedName } from "@/lib/email-log";
import { dailySummaryEmail } from "@/lib/email-templates";
import { recipientLocales } from "@/lib/recipient-locale";
import { apiError } from "@/lib/api-response";

const runExclusive = createRunGuard("daily-summary");

export async function POST(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return apiError("unauthorized", 401);
  }

  const run = await runExclusive(send);
  if (!run.ran) {
    return apiError("alreadyRunning", 409);
  }
  return run.result;
}

async function send() {
  const startedAt = new Date();
  const { results, failedChapters } = await forEachChapter("POST /api/cron/daily-summary", sendForChapter);
  const total = (key: keyof (typeof results)[number]) => sum(results.map((result) => result[key]));
  logJobFinished("daily-summary", startedAt, { emailsSent: total("emailsSent"), emailsFailed: total("emailsFailed"), chaptersFailed: failedChapters.length });
  return NextResponse.json(
    {
      message: `Sent ${total("emailsSent")} email(s)`,
      emailsFailed: total("emailsFailed"),
      signups: total("signups"),
      actionsTomorrow: total("actionsTomorrow"),
      unsubscribes: total("unsubscribes"),
      failedChapters,
    },
    jobStatus(failedChapters, total("emailsFailed"))
  );
}

async function sendForChapter({ chapter, db, startedAt, pause }: ChapterRun) {
  const todayUTC = new Date(Date.UTC(startedAt.getUTCFullYear(), startedAt.getUTCMonth(), startedAt.getUTCDate()));
  const tomorrowUTC = new Date(Date.UTC(startedAt.getUTCFullYear(), startedAt.getUTCMonth(), startedAt.getUTCDate() + 1));
  const dayAfterTomorrowUTC = new Date(Date.UTC(startedAt.getUTCFullYear(), startedAt.getUTCMonth(), startedAt.getUTCDate() + 2));

  // What is new since the run a day ago, not since midnight: that would leave out whoever
  // signs up or cancels in the evening after the job. From the full hour, because the
  // scheduler is never exact to the second; better named twice than never.
  const newSince = new Date(startedAt);
  newSince.setUTCHours(startedAt.getUTCHours() - 24, 0, 0, 0);

  // Find all new registrations
  const newSignups = await db.signup.findMany({
    where: {
      createdAt: {
        gte: newSince,
        lt: startedAt,
      },
    },
    include: {
      action: true,
    },
  });

  // Find all active actions happening tomorrow
  const actionsTomorrow = await db.action.findMany({
    where: {
      date: { gte: tomorrowUTC, lt: dayAfterTomorrowUTC },
      status: { in: ["ACTIVE", "CHANGED"] },
    },
    include: { signups: true },
  });

  // Find the new self-cancellations via EmailLog
  const newUnsubscribes = await db.emailLog.findMany({
    where: {
      type: "UNSUBSCRIBE",
      sentAt: {
        gte: newSince,
        lt: startedAt,
      },
    },
    include: {
      action: { select: { title: true, date: true, contactEmail: true, contactName: true } },
    },
  });

  if (newSignups.length === 0 && actionsTomorrow.length === 0 && newUnsubscribes.length === 0) {
    return { emailsSent: 0, emailsFailed: 0, signups: 0, actionsTomorrow: 0, unsubscribes: 0 };
  }

  // Group by contactEmail
  const byContact = new Map<
    string,
    {
      name: string;
      actions: Map<string, { title: string; date: Date; startTime: string; signups: typeof newSignups }>;
      actionsTomorrow: { title: string; date: Date; startTime: string; endTime: string; address: string; signups: { firstName: string; lastName: string; email: string; phone: string | null; signalName: string | null }[] }[];
      unsubscribes: { firstName: string; lastName: string; actionTitle: string; actionDate: Date }[];
    }
  >();

  for (const signup of newSignups) {
    const { contactEmail: email, contactName: name } = signup.action;

    if (!byContact.has(email)) {
      byContact.set(email, { name, actions: new Map(), actionsTomorrow: [], unsubscribes: [] });
    }

    const entry = byContact.get(email)!;
    if (!entry.actions.has(signup.actionId)) {
      entry.actions.set(signup.actionId, {
        title: signup.action.title,
        date: signup.action.date,
        startTime: signup.action.startTime,
        signups: [],
      });
    }

    entry.actions.get(signup.actionId)!.signups.push(signup);
  }

  // Add tomorrow's actions to the map
  for (const action of actionsTomorrow) {
    const { contactEmail: email, contactName: name } = action;

    if (!byContact.has(email)) {
      byContact.set(email, { name, actions: new Map(), actionsTomorrow: [], unsubscribes: [] });
    }

    byContact.get(email)!.actionsTomorrow.push({
      title: action.title,
      date: action.date,
      startTime: action.startTime,
      endTime: action.endTime,
      address: action.address,
      signups: action.signups.map((an) => ({
        firstName: an.firstName,
        lastName: an.lastName,
        email: an.email,
        phone: an.phone,
        signalName: an.signalName,
      })),
    });
  }

  // Add the new cancellations to the map
  for (const log of newUnsubscribes) {
    if (!log.action) continue; // action was deleted

    const { contactEmail: email, contactName: name } = log.action;

    if (!byContact.has(email)) {
      byContact.set(email, { name, actions: new Map(), actionsTomorrow: [], unsubscribes: [] });
    }

    const { firstName, lastName } = unsubscribedName(log.status);

    byContact.get(email)!.unsubscribes.push({
      firstName,
      lastName,
      actionTitle: log.action.title,
      actionDate: log.action.date,
    });
  }

  // Send one email per contact, skipping anyone who already got
  // today's summary from an earlier run
  const already = await alreadyNotified(db, "DAILY_SUMMARY", startedAt);
  const localeFor = await recipientLocales(chapter, [...byContact.keys()]);
  let emailsSent = 0;
  let emailsFailed = 0;

  for (const [email, { name, actions, actionsTomorrow: tomorrowList, unsubscribes }] of byContact) {
    if (already.has(email)) continue;
    await pause();
    const actionsList = Array.from(actions.values()).map((a) => ({
      title: a.title,
      date: a.date,
      startTime: a.startTime,
      signups: a.signups.map((an) => ({
        firstName: an.firstName,
        lastName: an.lastName,
        email: an.email,
        phone: an.phone,
        signalName: an.signalName,
      })),
    }));

    const emailData = dailySummaryEmail(localeFor(email), chapter, name, todayUTC, actionsList, tomorrowList, unsubscribes);
    const sent = await sendEmail({
      chapter,
      to: email,
      ...emailData,
      type: "DAILY_SUMMARY",
    });
    if (sent) emailsSent++;
    else emailsFailed++;
  }

  return {
    emailsSent,
    emailsFailed,
    signups: newSignups.length,
    actionsTomorrow: actionsTomorrow.length,
    unsubscribes: newUnsubscribes.length,
  };
}
