import { NextRequest, NextResponse } from "next/server";
import type { Language } from "@prisma/client";
import { currentDb } from "@/lib/chapter-db";
import { isCronAuthorized } from "@/lib/cron-auth";
import { alreadyNotified, createRunGuard } from "@/lib/cron-guard";
import { sendEmail } from "@/lib/email";
import { getChapterSettings } from "@/lib/chapter-settings";
import { reminderEmail } from "@/lib/email-templates";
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
  // Determine "tomorrow" in Berlin local time.
  // The cron runs at 17:00 UTC (= 19:00 CEST / 18:00 CET).
  // We compute tomorrow's date boundaries in the Europe/Berlin timezone so
  // that datum comparisons match the local calendar date stored in the DB.
  const now = new Date();
  const berlinFormatter = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = berlinFormatter.formatToParts(now);
  const berlinDay = Number(parts.find((p) => p.type === "day")!.value);
  const berlinMonth = Number(parts.find((p) => p.type === "month")!.value) - 1;
  const berlinYear = Number(parts.find((p) => p.type === "year")!.value);

  // Midnight UTC for tomorrow and day-after-tomorrow in Berlin local time
  const tomorrowBerlinStart = new Date(Date.UTC(berlinYear, berlinMonth, berlinDay + 1));
  const dayAfterBerlinStart = new Date(Date.UTC(berlinYear, berlinMonth, berlinDay + 2));

  // Find all registrations for active actions happening tomorrow
  const signups = await db.signup.findMany({
    where: {
      action: {
        date: { gte: tomorrowBerlinStart, lt: dayAfterBerlinStart },
        status: { in: ["ACTIVE", "CHANGED"] },
      },
    },
    include: { action: true },
    // The newest signup decides the language, if the account doesn't
    orderBy: { createdAt: "asc" },
  });

  if (signups.length === 0) {
    return NextResponse.json({ message: "No signups for tomorrow", emailsSent: 0 });
  }

  // Group by volunteer email – one person may be registered for several actions tomorrow
  const byEmail = new Map<
    string,
    {
      firstName: string;
      language: Language | null;
      actions: {
        title: string;
        description: string | null;
        date: Date;
        startTime: string;
        endTime: string;
        address: string;
        contactName: string;
        contactEmail: string;
        contactPhone: string;
        cancelToken: string | null;
      }[];
    }
  >();

  for (const signup of signups) {
    const { email, firstName, cancelToken, action } = signup;

    if (!byEmail.has(email)) {
      byEmail.set(email, { firstName, language: null, actions: [] });
    }
    // One without a language says nothing, so an older one still counts
    if (signup.locale) byEmail.get(email)!.language = signup.locale;

    byEmail.get(email)!.actions.push({
      title: action.title,
      description: action.description,
      date: action.date,
      startTime: action.startTime,
      endTime: action.endTime,
      address: action.address,
      contactName: action.contactName,
      contactEmail: action.contactEmail,
      contactPhone: action.contactPhone,
      cancelToken,
    });
  }

  const randomDelay = () =>
    new Promise<void>((resolve) =>
      setTimeout(resolve, 25_000 + Math.random() * 20_000)
    );

  // Send one reminder email per volunteer, skipping anyone already reminded
  // by an earlier run today
  const already = await alreadyNotified(db, "REMINDER");
  const chapter = await getChapterSettings();
  const localeFor = await recipientLocales(chapter, [...byEmail.keys()]);
  let emailsSent = 0;
  let first = true;

  for (const [email, { firstName, language, actions }] of byEmail) {
    if (already.has(email)) continue;
    if (!first) await randomDelay();
    first = false;
    const emailData = reminderEmail(localeFor(email, language), chapter, firstName, actions);
    await sendEmail({
      chapter,
      to: email,
      ...emailData,
      type: "REMINDER",
    });
    emailsSent++;
  }

  return NextResponse.json({
    message: `Sent ${emailsSent} reminder email(s)`,
    emailsSent,
    signups: signups.length,
  });
}
