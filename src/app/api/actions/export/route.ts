import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createActionsExcel, createActionsTxt } from "@/lib/excel";
import { isCategoryValue } from "@/lib/categories";
import { format } from "date-fns/format";
import { startOfDay } from "date-fns/startOfDay";
import { endOfDay } from "date-fns/endOfDay";
import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import { startOfWeek } from "date-fns/startOfWeek";
import { endOfWeek } from "date-fns/endOfWeek";
import { max } from "date-fns/max";
import { de } from "date-fns/locale/de";
import { TEAMS_INCLUDE, manageableActionWhere } from "@/lib/action-teams";
import { getChapterSettings } from "@/lib/chapter-settings";
import { labels } from "@/lib/labels";
import { FALLBACK_LOCALE } from "@/i18n/locales";
import { translator } from "@/i18n/messages";
import { isAdmin } from "@/lib/roles";

export async function GET(req: NextRequest) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;

  const { searchParams } = new URL(req.url);
  const exportFormat = searchParams.get("format") || "xlsx";
  const teamId = searchParams.get("teamId");
  const dateFilter = searchParams.get("dateFilter");
  const activeOnly = searchParams.get("activeOnly") === "true";
  const category = searchParams.get("category");
  const hidePast = searchParams.get("hidePast") === "true";
  const onlyOwn = searchParams.get("mine") === "true";

  // Team isolation: experts get only actions of their own teams or self-created ones
  const where = manageableActionWhere(session.user);

  // Experts may filter only by their own teams; foreign teamIds are ignored
  if (teamId && (isAdmin(session.user) || session.user.teamIds?.includes(teamId))) {
    where.teams = { some: { teamId } };
  }

  if (onlyOwn) {
    where.createdById = session.user.id;
  }

  // Apply the date filter to Prisma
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
    // weekStartsOn: 1 -> Monday
    dateWhere = {
      gte: startOfWeek(now, { weekStartsOn: 1 }),
      lte: endOfWeek(now, { weekStartsOn: 1 }),
    };
  }

  // Hide past ones (older than 1 day), as in the dashboard list
  if (hidePast) {
    const cutoff = startOfDay(subDays(now, 1));
    dateWhere = { ...dateWhere, gte: dateWhere ? max([dateWhere.gte, cutoff]) : cutoff };
  }
  if (dateWhere) {
    where.date = dateWhere;
  }

  // Apply the status filter to Prisma
  if (activeOnly) {
    where.status = { in: ["ACTIVE", "CHANGED"] };
  }

  // Apply the category filter to Prisma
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

  const chapter = await getChapterSettings();
  const { formatDistrict, categoryLabel } = labels(translator(FALLBACK_LOCALE), chapter);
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

  const buffer = await createActionsExcel(chapter, exportData);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="aktionen.xlsx"`,
    },
  });
}