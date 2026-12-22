import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ALLE_WAHLKREISE_LABEL } from "@/lib/wahlkreis-label";
import { audit } from "@/lib/audit";
import { createAuswertungExcel } from "@/lib/excel";
import { getISOWeek } from "date-fns/getISOWeek";
import { getISOWeekYear } from "date-fns/getISOWeekYear";

export async function GET() {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    totalAktionen,
    abgesagteAktionen,
    totalAnmeldungen,
    wahlkreise,
    historicalAggregate,
    archivedByWahlkreis,
    pastAktionen,
    upcomingAktionen,
    teams,
    archivedByTeam,
    liveAktionenForKW,
    archivedForKW,
    anmeldungenAlleWahlkreise,
  ] = await Promise.all([
    prisma.action.count(),
    prisma.action.count({ where: { status: "CANCELLED" } }),
    prisma.signup.count(),
    prisma.district.findMany({
      include: {
        actions: {
          include: { _count: { select: { signups: true } } },
        },
      },
      orderBy: { number: "asc" },
    }),
    prisma.actionStatistic.aggregate({ _sum: { signupCount: true } }),
    prisma.actionStatistic.groupBy({
      by: ["districtId"],
      _sum: { signupCount: true },
    }),
    prisma.action.count({ where: { date: { lt: today } } }),
    prisma.action.count({ where: { date: { gte: today } } }),
    prisma.team.findMany({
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
      select: { teamId: true, statistic: { select: { signupCount: true, actionId: true } } },
    }),
    prisma.action.findMany({
      select: { date: true, signups: { select: { id: true } } },
    }),
    prisma.actionStatistic.findMany({
      select: { actionDate: true, signupCount: true, actionId: true },
    }),
    prisma.signup.count({ where: { action: { districtId: null } } }),
  ]);

  const historicalSum = historicalAggregate._sum.signupCount ?? 0;
  const archivedMap = new Map(
    archivedByWahlkreis.map((r) => [r.districtId, r._sum.signupCount ?? 0])
  );

  const anmeldungenByWahlkreis: { wahlkreis: string; nummer: number | null; count: number }[] =
    wahlkreise.map((wk) => ({
      wahlkreis: wk.name,
      nummer: wk.number,
      count:
        wk.actions.reduce((sum, a) => sum + a._count.signups, 0) +
        (archivedMap.get(wk.id) ?? 0),
    }));
  // Aktionen fuer alle Wahlkreise: eigene Zeile, nur wenn es dort Anmeldungen gibt
  const alleWahlkreiseCount = anmeldungenAlleWahlkreise + (archivedMap.get(null) ?? 0);
  if (alleWahlkreiseCount > 0) {
    anmeldungenByWahlkreis.push({ wahlkreis: ALLE_WAHLKREISE_LABEL, nummer: null, count: alleWahlkreiseCount });
  }

  const archivedTeamMap = new Map<string, { staende: number; anmeldungen: number }>();
  for (const r of archivedByTeam) {
    const entry = archivedTeamMap.get(r.teamId) ?? { staende: 0, anmeldungen: 0 };
    // Gibt es die Aktion noch, zaehlt sie schon als Stand ueber die Live-Daten
    if (r.statistic.actionId === null) entry.staende += 1;
    entry.anmeldungen += r.statistic.signupCount;
    archivedTeamMap.set(r.teamId, entry);
  }

  const staendeByTeam = teams
    .map((t) => ({
      team: t.name,
      count: t._count.actions + (archivedTeamMap.get(t.id)?.staende ?? 0),
    }))
    .sort((a, b) => b.count - a.count);

  const anmeldungenByTeam = teams
    .map((t) => ({
      team: t.name,
      count:
        t.actions.reduce((sum, a) => sum + a.action._count.signups, 0) +
        (archivedTeamMap.get(t.id)?.anmeldungen ?? 0),
    }))
    .sort((a, b) => b.count - a.count);

  const kwMap = new Map<
    string,
    { kw: number; year: number; staende: number; anmeldungen: number }
  >();

  for (const a of liveAktionenForKW) {
    const kw = getISOWeek(a.date);
    const year = getISOWeekYear(a.date);
    const key = `${year}-${String(kw).padStart(2, "0")}`;
    const existing = kwMap.get(key) ?? { kw, year, staende: 0, anmeldungen: 0 };
    existing.staende += 1;
    existing.anmeldungen += a.signups.length;
    kwMap.set(key, existing);
  }

  for (const s of archivedForKW) {
    const kw = getISOWeek(s.actionDate);
    const year = getISOWeekYear(s.actionDate);
    const key = `${year}-${String(kw).padStart(2, "0")}`;
    const existing = kwMap.get(key) ?? { kw, year, staende: 0, anmeldungen: 0 };
    if (s.actionId === null) existing.staende += 1;
    existing.anmeldungen += s.signupCount;
    kwMap.set(key, existing);
  }

  const byKalenderwoche = Array.from(kwMap.values()).sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.kw - b.kw
  );

  const buffer = await createAuswertungExcel({
    totalAktionen,
    totalAnmeldungenGesamt: totalAnmeldungen + historicalSum,
    upcomingAktionen,
    pastAktionen,
    abgesagteAktionen,
    anmeldungenByWahlkreis,
    staendeByTeam,
    anmeldungenByTeam,
    byKalenderwoche,
  });

  audit("EXPORT_STATISTIK", session.user.id);

  return new NextResponse(buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="auswertung.xlsx"',
    },
  });
}
