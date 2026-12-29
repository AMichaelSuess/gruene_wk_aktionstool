import { NextRequest, NextResponse } from "next/server";
import { currentDb } from "@/lib/chapter-db";
import { isCronAuthorized } from "@/lib/cron-auth";
import { alreadyNotified, createRunGuard } from "@/lib/cron-guard";
import { sendEmail } from "@/lib/email";
import { unsubscribedName } from "@/lib/email-log";
import { getChapterSettings } from "@/lib/chapter-settings";
import { dailySummaryEmail } from "@/lib/email-templates";
import { recipientLocales } from "@/lib/recipient-locale";
import { apiError } from "@/lib/api-response";

const runExclusive = createRunGuard();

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
  const db = await currentDb();
  const now = new Date();
  const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const tomorrowUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const dayAfterTomorrowUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 2));

  // Find all registrations from today
  const todaysSignups = await db.signup.findMany({
    where: {
      createdAt: {
        gte: todayUTC,
        lt: tomorrowUTC,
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

  // Find today's self-cancellations via EmailLog
  const todaysUnsubscribes = await db.emailLog.findMany({
    where: {
      type: "UNSUBSCRIBE",
      sentAt: {
        gte: todayUTC,
        lt: tomorrowUTC,
      },
    },
    include: {
      action: { select: { title: true, date: true, contactEmail: true, contactName: true } },
    },
  });

  if (todaysSignups.length === 0 && actionsTomorrow.length === 0 && todaysUnsubscribes.length === 0) {
    return NextResponse.json({ message: "No new signups and no actions tomorrow" });
  }

  // Group by contactEmail
  const byContact = new Map<
    string,
    {
      name: string;
      actions: Map<string, { title: string; date: Date; startTime: string; signups: typeof todaysSignups }>;
      actionsTomorrow: { title: string; date: Date; startTime: string; endTime: string; address: string; signups: { firstName: string; lastName: string; email: string; phone: string | null; signalName: string | null }[] }[];
      unsubscribes: { firstName: string; lastName: string; actionTitle: string; actionDate: Date }[];
    }
  >();

  for (const signup of todaysSignups) {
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

  // Add today's cancellations to the map
  for (const log of todaysUnsubscribes) {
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

  const randomDelay = () =>
    new Promise<void>((resolve) =>
      setTimeout(resolve, 25_000 + Math.random() * 20_000)
    );

  // Send one email per contact, skipping anyone who already got
  // today's summary from an earlier run
  const already = await alreadyNotified(db, "DAILY_SUMMARY");
  const chapter = await getChapterSettings();
  const localeFor = await recipientLocales(chapter, [...byContact.keys()]);
  let emailsSent = 0;
  let first = true;

  for (const [email, { name, actions, actionsTomorrow: tomorrowList, unsubscribes }] of byContact) {
    if (already.has(email)) continue;
    if (!first) await randomDelay();
    first = false;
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
    await sendEmail({
      chapter,
      to: email,
      ...emailData,
      type: "DAILY_SUMMARY",
    });
    emailsSent++;
  }

  return NextResponse.json({
    message: `Sent ${emailsSent} email(s)`,
    signups: todaysSignups.length,
    actionsTomorrow: actionsTomorrow.length,
    unsubscribes: todaysUnsubscribes.length,
  });
}
