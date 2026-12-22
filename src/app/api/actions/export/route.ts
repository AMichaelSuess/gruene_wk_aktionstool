import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createActionsExcel, createActionsTxt } from "@/lib/excel";
import { isCategoryValue, categoryLabel } from "@/lib/kategorien";
import { format } from "date-fns/format";
import { startOfDay } from "date-fns/startOfDay";
import { endOfDay } from "date-fns/endOfDay";
import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import { startOfWeek } from "date-fns/startOfWeek";
import { endOfWeek } from "date-fns/endOfWeek";
import { max } from "date-fns/max";
import { de } from "date-fns/locale/de";
import { TEAMS_INCLUDE, expertActionWhere } from "@/lib/aktion-teams";
import { formatDistrict } from "@/lib/wahlkreis-label";
import { apiError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return apiError("unauthorized", 401);
  }

  const { searchParams } = new URL(req.url);
  const exportFormat = searchParams.get("format") || "xlsx";
  const teamId = searchParams.get("teamId");
  const dateFilter = searchParams.get("dateFilter");
  const activeOnly = searchParams.get("activeOnly") === "true";
  const category = searchParams.get("category");
  const hidePast = searchParams.get("hidePast") === "true";
  const onlyOwn = searchParams.get("mine") === "true";

  const where: Prisma.ActionWhereInput = {};

  if (session.user.role === "EXPERT") {
    // Team-Isolation: nur Aktionen der eigenen Teams oder selbst erstellte
    Object.assign(where, expertActionWhere(session.user));
    // Team-Filter nur fuer eigene Teams; fremde teamIds werden ignoriert
    if (teamId && session.user.teamIds?.includes(teamId)) {
      where.teams = { some: { teamId } };
    }
  } else if (teamId) {
    where.teams = { some: { teamId } };
  }

  if (onlyOwn) {
    where.createdById = session.user.id;
  }

  // Datums-Filter auf Prisma anwenden
  const now = new Date();
  let dateWhere: { gte: Date; lte?: Date } | undefined;
  if (dateFilter === "today") {
    dateWhere = {
      gte: startOfDay(now),
      lte: endOfDay(now),
    };
  } else if (dateFilter === "tomorrow") {
    const tomorrow = addDays(now, 1);
    dateWhere = {
      gte: startOfDay(tomorrow),
      lte: endOfDay(tomorrow),
    };
  } else if (dateFilter === "week") {
    // weekStartsOn: 1 -> Montag
    dateWhere = {
      gte: startOfWeek(now, { weekStartsOn: 1 }),
      lte: endOfWeek(now, { weekStartsOn: 1 }),
    };
  }

  // Vergangene ausblenden (aelter als 1 Tag), wie in der Dashboard-Liste
  if (hidePast) {
    const cutoff = startOfDay(subDays(now, 1));
    dateWhere = { ...dateWhere, gte: dateWhere ? max([dateWhere.gte, cutoff]) : cutoff };
  }
  if (dateWhere) {
    where.date = dateWhere;
  }

  // Status-Filter auf Prisma anwenden
  if (activeOnly) {
    where.status = { in: ["ACTIVE", "CHANGED"] };
  }

  // Kategorie-Filter auf Prisma anwenden
  if (category) {
    const categories = category
      .split(",")
      .map((k) => k.trim())
      .filter(isCategoryValue);
    if (categories.length > 0) {
      where.category = { in: categories };
    }
  }

  const actions = await prisma.action.findMany({
    where,
    include: {
      district: true,
      teams: TEAMS_INCLUDE,
      _count: { select: { signups: true } },
    },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });

  audit("EXPORT_ACTIONS", session.user.id, {
    format: exportFormat,
    teamId,
    dateFilter,
    category,
    hidePast,
    onlyOwn,
    count: actions.length,
  });

  const exportData = actions.map((a) => ({
    title: a.title,
    description: a.description,
    date: format(a.date, "dd.MM.yyyy", { locale: de }),
    dateWithWeekday: format(a.date, "dd.MM.yyyy (EEE)", { locale: de }),
    startTime: a.startTime,
    endTime: a.endTime,
    address: a.address,
    district: formatDistrict(a.district),
    category: categoryLabel(a.category),
    teams: a.teams.map((t) => t.team.name).join(", "),
    status: a.status,
    signups: a._count.signups,
    maxParticipants: a.maxParticipants,
    contactName: a.contactName,
  }));

  if (exportFormat === "txt") {
    const txt = createActionsTxt(exportData);
    return new NextResponse(txt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="aktionen.txt"`,
      },
    });
  }

  const buffer = await createActionsExcel(exportData);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="aktionen.xlsx"`,
    },
  });
}