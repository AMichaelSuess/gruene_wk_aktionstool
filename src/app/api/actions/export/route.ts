import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createAktionenExcel, createAktionenTxt } from "@/lib/excel";
import { isKategorieValue, kategorieLabel } from "@/lib/kategorien";
import { format } from "date-fns/format";
import { startOfDay } from "date-fns/startOfDay";
import { endOfDay } from "date-fns/endOfDay";
import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import { startOfWeek } from "date-fns/startOfWeek";
import { endOfWeek } from "date-fns/endOfWeek";
import { max } from "date-fns/max";
import { de } from "date-fns/locale/de";
import { TEAMS_INCLUDE, expertAktionWhere } from "@/lib/aktion-teams";
import { formatWahlkreis } from "@/lib/wahlkreis-label";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const exportFormat = searchParams.get("format") || "xlsx";
  const teamId = searchParams.get("teamId");
  const dateFilter = searchParams.get("dateFilter");
  const activeOnly = searchParams.get("activeOnly") === "true";
  const kategorie = searchParams.get("category");
  const hidePast = searchParams.get("hidePast") === "true";
  const nurEigene = searchParams.get("mine") === "true";

  const where: Prisma.AktionWhereInput = {};

  if (session.user.role === "EXPERT") {
    // Team-Isolation: nur Aktionen der eigenen Teams oder selbst erstellte
    Object.assign(where, expertAktionWhere(session.user));
    // Team-Filter nur fuer eigene Teams; fremde teamIds werden ignoriert
    if (teamId && session.user.teamIds?.includes(teamId)) {
      where.teams = { some: { teamId } };
    }
  } else if (teamId) {
    where.teams = { some: { teamId } };
  }

  if (nurEigene) {
    where.createdById = session.user.id;
  }

  // Datums-Filter auf Prisma anwenden
  const now = new Date();
  let datumFilter: { gte: Date; lte?: Date } | undefined;
  if (dateFilter === "heute") {
    datumFilter = {
      gte: startOfDay(now),
      lte: endOfDay(now),
    };
  } else if (dateFilter === "morgen") {
    const tomorrow = addDays(now, 1);
    datumFilter = {
      gte: startOfDay(tomorrow),
      lte: endOfDay(tomorrow),
    };
  } else if (dateFilter === "woche") {
    // weekStartsOn: 1 -> Montag
    datumFilter = {
      gte: startOfWeek(now, { weekStartsOn: 1 }),
      lte: endOfWeek(now, { weekStartsOn: 1 }),
    };
  }

  // Vergangene ausblenden (aelter als 1 Tag), wie in der Dashboard-Liste
  if (hidePast) {
    const cutoff = startOfDay(subDays(now, 1));
    datumFilter = { ...datumFilter, gte: datumFilter ? max([datumFilter.gte, cutoff]) : cutoff };
  }
  if (datumFilter) {
    where.datum = datumFilter;
  }

  // Status-Filter auf Prisma anwenden
  if (activeOnly) {
    where.status = { in: ["AKTIV", "GEAENDERT"] };
  }

  // Kategorie-Filter auf Prisma anwenden
  if (kategorie) {
    const kategorien = kategorie
      .split(",")
      .map((k) => k.trim())
      .filter(isKategorieValue);
    if (kategorien.length > 0) {
      where.kategorie = { in: kategorien };
    }
  }

  const aktionen = await prisma.aktion.findMany({
    where,
    include: {
      wahlkreis: true,
      teams: TEAMS_INCLUDE,
      _count: { select: { anmeldungen: true } },
    },
    orderBy: [{ datum: "asc" }, { startzeit: "asc" }],
  });

  audit("EXPORT_AKTIONEN", session.user.id, {
    format: exportFormat,
    teamId,
    dateFilter,
    kategorie,
    hidePast,
    nurEigene,
    count: aktionen.length,
  });

  const exportData = aktionen.map((a) => ({
    titel: a.titel,
    beschreibung: a.beschreibung,
    datum: format(a.datum, "dd.MM.yyyy", { locale: de }),
    datumMitTag: format(a.datum, "dd.MM.yyyy (EEE)", { locale: de }),
    startzeit: a.startzeit,
    endzeit: a.endzeit,
    adresse: a.adresse,
    wahlkreis: formatWahlkreis(a.wahlkreis),
    kategorie: kategorieLabel(a.kategorie),
    teams: a.teams.map((t) => t.team.name).join(", "),
    status: a.status,
    anmeldungen: a._count.anmeldungen,
    maxTeilnehmer: a.maxTeilnehmer,
    ansprechpersonName: a.ansprechpersonName,
  }));

  if (exportFormat === "txt") {
    const txt = createAktionenTxt(exportData);
    return new NextResponse(txt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="aktionen.txt"`,
      },
    });
  }

  const buffer = await createAktionenExcel(exportData);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="aktionen.xlsx"`,
    },
  });
}