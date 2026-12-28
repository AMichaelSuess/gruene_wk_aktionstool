import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { getChapterSettings } from "@/lib/chapter-settings";
import { allDistrictsLabel } from "@/lib/district-label";
import { getISOWeek } from "date-fns/getISOWeek";
import { getISOWeekYear } from "date-fns/getISOWeekYear";
import type { Prisma } from "@prisma/client";
import { manageableActionWhere } from "@/lib/action-teams";
import { ANONYMOUS_DOMAIN } from "@/lib/anonymize";
import { isAdmin, STAFF_ROLES } from "@/lib/roles";

// Admins see everything; experts only their teams and actions they created
export async function GET() {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;

  const admin = isAdmin(session.user);
  const teamIds = session.user.teamIds ?? [];
  const actionWhere = manageableActionWhere(session.user);
  // Archived actions only know their teams, not who created them
  const statisticWhere: Prisma.ActionStatisticWhereInput = admin
    ? {}
    : { teams: { some: { teamId: { in: teamIds } } } };
  const teamWhere: Prisma.TeamWhereInput = admin ? {} : { id: { in: teamIds } };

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
    // Neither volunteers nor deleted people whose actions remain
    prisma.user.count({
      where: {
        role: { in: STAFF_ROLES },
        NOT: { email: { endsWith: ANONYMOUS_DOMAIN } },
        ...(admin ? {} : { teams: { some: { teamId: { in: teamIds } } } }),
      },
    }),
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
    // An archived action counts for each of its teams
    prisma.actionStatisticTeam.findMany({
      where: admin ? {} : { teamId: { in: teamIds } },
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
  // Actions for all districts: own row, only if they have signups
  const allDistrictsCount = signupsAllDistricts + (archivedMap.get(null) ?? 0);
  if (allDistrictsCount > 0) {
    signupsByDistrict.push({ district: allDistrictsLabel(await getChapterSettings()), number: null, count: allDistrictsCount });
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
