import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { getChapterSettings } from "@/lib/chapter-settings";
import { downloadLocale } from "@/lib/download-locale";
import { translator } from "@/i18n/messages";
import { audit } from "@/lib/audit";
import { createStatisticsExcel } from "@/lib/excel";
import { getISOWeek } from "date-fns/getISOWeek";
import { getISOWeekYear } from "date-fns/getISOWeekYear";

export async function GET(req: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const chapter = await getChapterSettings();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    totalActions,
    cancelledActions,
    totalSignups,
    districts,
    historicalAggregate,
    archivedByDistrict,
    pastActions,
    upcomingActions,
    teams,
    archivedByTeam,
    liveActionsForWeek,
    archivedForWeek,
    signupsAllDistricts,
  ] = await Promise.all([
    db.action.count(),
    db.action.count({ where: { status: "CANCELLED" } }),
    db.signup.count(),
    db.district.findMany({
      include: {
        actions: {
          include: { _count: { select: { signups: true } } },
        },
      },
      orderBy: { number: "asc" },
    }),
    db.actionStatistic.aggregate({ _sum: { signupCount: true } }),
    db.actionStatistic.groupBy({
      by: ["districtId"],
      _sum: { signupCount: true },
    }),
    db.action.count({ where: { date: { lt: today } } }),
    db.action.count({ where: { date: { gte: today } } }),
    db.team.findMany({
      select: {
        id: true,
        name: true,
        _count: { select: { actions: true } },
        actions: {
          select: { action: { select: { _count: { select: { signups: true } } } } },
        },
      },
      orderBy: { name: "asc" },
    }),
    // An archived action counts for each of its teams
    db.actionStatisticTeam.findMany({
      select: { teamId: true, statistic: { select: { signupCount: true, actionId: true } } },
    }),
    db.action.findMany({
      select: { date: true, signups: { select: { id: true } } },
    }),
    db.actionStatistic.findMany({
      select: { actionDate: true, signupCount: true, actionId: true },
    }),
    db.signup.count({ where: { action: { districtId: null } } }),
  ]);

  const historicalSum = historicalAggregate._sum.signupCount ?? 0;
  const archivedMap = new Map(
    archivedByDistrict.map((r) => [r.districtId, r._sum.signupCount ?? 0])
  );

  const signupsByDistrict: { district: string | null; number: number | null; count: number }[] =
    districts.map((dist) => ({
      district: dist.name,
      number: dist.number,
      count:
        dist.actions.reduce((sum, a) => sum + a._count.signups, 0) +
        (archivedMap.get(dist.id) ?? 0),
    }));
  // Actions for all districts: own row, only if there are signups
  const allDistrictsCount = signupsAllDistricts + (archivedMap.get(null) ?? 0);
  if (allDistrictsCount > 0) {
    signupsByDistrict.push({ district: null, number: null, count: allDistrictsCount });
  }

  const archivedTeamMap = new Map<string, { infoStands: number; signups: number }>();
  for (const r of archivedByTeam) {
    const entry = archivedTeamMap.get(r.teamId) ?? { infoStands: 0, signups: 0 };
    // If the action still exists, it already counts as an info stand via the live data
    if (r.statistic.actionId === null) entry.infoStands += 1;
    entry.signups += r.statistic.signupCount;
    archivedTeamMap.set(r.teamId, entry);
  }

  const infoStandsByTeam = teams
    .map((t) => ({
      team: t.name,
      count: t._count.actions + (archivedTeamMap.get(t.id)?.infoStands ?? 0),
    }))
    .sort((a, b) => b.count - a.count);

  const signupsByTeam = teams
    .map((t) => ({
      team: t.name,
      count:
        t.actions.reduce((sum, a) => sum + a.action._count.signups, 0) +
        (archivedTeamMap.get(t.id)?.signups ?? 0),
    }))
    .sort((a, b) => b.count - a.count);

  const weekMap = new Map<
    string,
    { week: number; year: number; infoStands: number; signups: number }
  >();

  for (const a of liveActionsForWeek) {
    const week = getISOWeek(a.date);
    const year = getISOWeekYear(a.date);
    const key = `${year}-${String(week).padStart(2, "0")}`;
    const existing = weekMap.get(key) ?? { week, year, infoStands: 0, signups: 0 };
    existing.infoStands += 1;
    existing.signups += a.signups.length;
    weekMap.set(key, existing);
  }

  for (const s of archivedForWeek) {
    const week = getISOWeek(s.actionDate);
    const year = getISOWeekYear(s.actionDate);
    const key = `${year}-${String(week).padStart(2, "0")}`;
    const existing = weekMap.get(key) ?? { week, year, infoStands: 0, signups: 0 };
    if (s.actionId === null) existing.infoStands += 1;
    existing.signups += s.signupCount;
    weekMap.set(key, existing);
  }

  const byCalendarWeek = Array.from(weekMap.values()).sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.week - b.week
  );

  const locale = downloadLocale(req.url);
  const buffer = await createStatisticsExcel(locale, chapter, {
    totalActions,
    totalSignupsOverall: totalSignups + historicalSum,
    upcomingActions,
    pastActions,
    cancelledActions,
    signupsByDistrict,
    infoStandsByTeam,
    signupsByTeam,
    byCalendarWeek,
  });

  audit("EXPORT_STATISTICS", session.user.id, { chapterId: db.chapterId });

  return new NextResponse(buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${translator(locale)("excel.files.statistics")}.xlsx"`,
    },
  });
}
