import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isCronAuthorized } from "@/lib/cron-auth";
import { logServerError } from "@/lib/audit";

const EMAIL_LOG_RETENTION_DAYS = 7;

function computeDeletionThreshold(datum: Date, endzeit: string): Date {
  const parts = endzeit.split(":");
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);

  if (isNaN(hours) || isNaN(minutes)) {
    throw new Error(`Ungültiges endzeit-Format: ${endzeit}`);
  }

  const end = new Date(datum);
  end.setUTCHours(hours, minutes, 0, 0);
  return new Date(end.getTime() + 72 * 60 * 60 * 1000);
}

export async function POST(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const aktionenToClean = await prisma.action.findMany({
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

  const now = new Date();
  const eligible = aktionenToClean.filter((a) => {
    try {
      return computeDeletionThreshold(a.date, a.endTime) <= now;
    } catch {
      return false;
    }
  });

  let processed = 0;
  let deleted = 0;
  const errors: string[] = [];

  for (const aktion of eligible) {
    try {
      await prisma.$transaction(async (tx) => {
        const count = await tx.signup.count({ where: { actionId: aktion.id } });

        if (aktion.statistic) {
          await tx.actionStatistic.update({
            where: { id: aktion.statistic.id },
            data: { signupCount: { increment: count } },
          });
        } else {
          await tx.actionStatistic.create({
            data: {
              actionId: aktion.id,
              signupCount: count,
              actionDate: aktion.date,
              districtId: aktion.districtId,
              teams: { create: aktion.teams.map(({ teamId }) => ({ teamId })) },
            },
          });
        }

        await tx.signup.deleteMany({ where: { actionId: aktion.id } });
        await tx.emailLog.deleteMany({ where: { actionId: aktion.id } });
      });

      processed++;
      deleted += aktion._count.signups;
    } catch (error) {
      logServerError("POST /api/cron/cleanup-signups", error);
      errors.push(aktion.id);
    }
  }

  // Send logs hold recipients' email addresses (and names for ABMELDUNG), and
  // confirmation logs carry no aktionId, so they are deleted by age as well.
  // The daily summary only reads today's logs, so 7 days is enough.
  const emailLogCutoff = new Date(now.getTime() - EMAIL_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const { count: emailLogsDeleted } = await prisma.emailLog.deleteMany({
    where: { sentAt: { lt: emailLogCutoff } },
  });

  return NextResponse.json({
    message: `${processed} Aktionen bereinigt, ${deleted} Anmeldungen gelöscht, ${emailLogsDeleted} Versandprotokolle gelöscht`,
    processed,
    deleted,
    emailLogsDeleted,
    errors,
  });
}
