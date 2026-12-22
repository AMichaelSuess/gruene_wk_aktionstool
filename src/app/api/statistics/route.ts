import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ALL_DISTRICTS_LABEL } from "@/lib/wahlkreis-label";
import { getISOWeek } from "date-fns/getISOWeek";
import { getISOWeekYear } from "date-fns/getISOWeekYear";
import type { Prisma } from "@prisma/client";
import { expertActionWhere } from "@/lib/aktion-teams";
import { apiError } from "@/lib/api-response";

// Admins sehen alles; Expert*innen nur ihre Teams und selbst angelegte Aktionen
export async function GET() {
  const session = await auth();
  if (!session) {
    return apiError("unauthorized", 401);
  }

  const isAdmin = session.user.role === "ADMIN";
  const teamIds = session.user.teamIds ?? [];
  const actionWhere: Prisma.ActionWhereInput = isAdmin ? {} : expertActionWhere(session.user);
  // Archivierte Aktionen kennen nur ihre Teams, nicht wer sie angelegt hat
  const statisticWhere: Prisma.ActionStatisticWhereInput = isAdmin
    ? {}
    : { teams: { some: { teamId: { in: teamIds } } } };
  const teamWhere: Prisma.TeamWhereInput = isAdmin ? {} : { id: { in: teamIds } };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    totalActions,
    activeActions,
    cancelledActions,
    totalSignups,
    teamCount,
    userCount,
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
    prisma.action.count({ where: actionWhere }),
    prisma.action.count({ where: { ...actionWhere, status: { in: ["ACTIVE", "CHANGED"] } } }),
    prisma.action.count({ where: { ...actionWhere, status: "CANCELLED" } }),
    prisma.signup.count({ where: { action: actionWhere } }),
    prisma.team.count({ where: teamWhere }),
    prisma.user.count({ where: isAdmin ? {} : { teams: { some: { teamId: { in: teamIds } } } } }),
    prisma.district.findMany({
      include: {
        actions: {
          where: actionWhere,
          include: { _count: { select: { signups: true } } },
        },
      },
      orderBy: { number: "asc" },
    }),
    prisma.actionStatistic.aggregate({ where: statisticWhere, _sum: { signupCount: true } }),
    prisma.actionStatistic.groupBy({
      by: ["districtId"],
      where: statisticWhere,
      _sum: { signupCount: true },
    }),
    prisma.action.count({ where: { ...actionWhere, date: { lt: today } } }),
    prisma.action.count({ where: { ...actionWhere, date: { gte: today } } }),
    prisma.team.findMany({
      where: teamWhere,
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
    // Eine archivierte Aktion zaehlt fuer jedes ihrer Teams
    prisma.actionStatisticTeam.findMany({
      where: isAdmin ? {} : { teamId: { in: teamIds } },
      select: { teamId: true, statistic: { select: { signupCount: true, actionId: true } } },
    }),
    prisma.action.findMany({
      where: actionWhere,
      select: { date: true, signups: { select: { id: true } } },
    }),
    prisma.actionStatistic.findMany({
      where: statisticWhere,
      select: { actionDate: true, signupCount: true, actionId: true },
    }),
    prisma.signup.count({ where: { action: { ...actionWhere, districtId: null } } }),
  ]);

  const historicalSum = historicalAggregate._sum.signupCount ?? 0;
  const archivedMap = new Map(
    archivedByDistrict.map((r) => [r.districtId, r._sum.signupCount ?? 0])
  );

  const signupsByDistrict: { district: string; number: number | null; count: number }[] =
    districts.map((dist) => ({
      district: dist.name,
      number: dist.number,
      count:
        dist.actions.reduce((sum, a) => sum + a._count.signups, 0) +
        (archivedMap.get(dist.id) ?? 0),
    }));
  // Aktionen fuer alle Wahlkreise: eigene Zeile, nur wenn es dort Anmeldungen gibt
  const allDistrictsCount = signupsAllDistricts + (archivedMap.get(null) ?? 0);
  if (allDistrictsCount > 0) {
    signupsByDistrict.push({ district: ALL_DISTRICTS_LABEL, number: null, count: allDistrictsCount });
  }

  const archivedTeamMap = new Map<string, { infoStands: number; signups: number }>();
  for (const r of archivedByTeam) {
    const entry = archivedTeamMap.get(r.teamId) ?? { infoStands: 0, signups: 0 };
    // Gibt es die Aktion noch, zaehlt sie schon als Stand ueber die Live-Daten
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

  return NextResponse.json({
    totalActions,
    activeActions,
    cancelledActions,
    totalSignups,
    totalSignupsOverall: totalSignups + historicalSum,
    teamCount,
    userCount,
    signupsByDistrict,
    pastActions,
    upcomingActions,
    infoStandsByTeam,
    signupsByTeam,
    byCalendarWeek,
  });
}
