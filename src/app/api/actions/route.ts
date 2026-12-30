import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireStaff, staffSession } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { initials } from "@/lib/initials";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { ZodError } from "zod";
import { actionSchema, bulkCategorySchema } from "@/lib/validators";
import { isCategoryValue } from "@/lib/categories";
import { getChapterSettings } from "@/lib/chapter-settings";
import { geocodeAddress } from "@/lib/geocoding";
import { hasStarted } from "@/lib/action-time";
import { parseActionIds } from "@/lib/filter-params";
import { audit, logServerError } from "@/lib/audit";
import {
  TEAMS_INCLUDE,
  districtExists,
  flattenTeams,
  manageableActionWhere,
  normalizeTeamIds,
  teamsExist,
} from "@/lib/action-teams";
import type { ApiErrorBody } from "@/lib/api-errors";
import { isAdmin } from "@/lib/roles";
import { apiError, rateLimited, validationError } from "@/lib/api-response";

// Rate limiting for public GET endpoint (SEC-05)
const isRateLimited = createRateLimiter(60, 60 * 1000); // per minute, list endpoint

function parseIsoDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const LIST_INCLUDE = {
  district: true,
  _count: { select: { signups: true } },
  teams: TEAMS_INCLUDE,
} satisfies Prisma.ActionInclude;

type ListAction = ReturnType<typeof flattenTeams<Prisma.ActionGetPayload<{ include: typeof LIST_INCLUDE }>>>;

// Public view: never expose the contact person's email/phone or internal user IDs.
// The public pages only show the contact person's initials.
function publicView({ contactEmail: _e, contactPhone: _t, createdById: _c, ...publicAction }: ListAction) {
  return { ...publicAction, contactName: initials(publicAction.contactName) };
}

// Declared, because TypeScript would drop the full list from an inferred
// return type: it has every field of the public one (see src/lib/api.ts)
type GetResponse = NextResponse<ListAction[] | ReturnType<typeof publicView>[] | ApiErrorBody>;

// GET: Public listing (active actions) or authenticated (team-filtered)
export async function GET(req: NextRequest): Promise<GetResponse> {
  if (isRateLimited(clientIp(req))) {
    return rateLimited("GET /api/actions");
  }
  const db = await currentDb();

  // Logged-in people who are not staff get the public view
  const session = await staffSession();
  const { searchParams } = new URL(req.url);

  const district = searchParams.get("district");
  const date = searchParams.get("from");
  const dateTo = searchParams.get("to");
  const timeOfDay = searchParams.get("timeOfDay");
  const category = searchParams.get("category");
  const teamId = searchParams.get("teamId");
  const isPublic = searchParams.get("public") === "true";
  // Shared link ("Mit dir geteilt"): only these actions
  const sharedIds = parseActionIds(searchParams.get("actions"));

  let where: Prisma.ActionWhereInput = {};
  const dateFilter: Prisma.DateTimeFilter = {};

  // Public: only active/changed, future actions
  if (!session || isPublic) {
    where.status = { in: ["ACTIVE", "CHANGED"] };
    dateFilter.gte = new Date(new Date().toISOString().split("T")[0]);
  } else {
    where = manageableActionWhere(session.user);
  }

  // Filters
  if (sharedIds.length > 0) {
    where.id = { in: sharedIds };
  }

  if (teamId && session && isAdmin(session.user)) {
    where.teams = { some: { teamId } };
  }

  if (district) {
    // Ignore anything that is not a whole number (would make Prisma throw)
    const districtNumbers = district.split(",").map(Number).filter(Number.isInteger);
    if (districtNumbers.length > 0) {
      // Actions for all districts (without a district) belong to every filter.
      // As an AND entry, because `where` already contains an OR for experts.
      const and = where.AND === undefined ? [] : Array.isArray(where.AND) ? where.AND : [where.AND];
      where.AND = [
        ...and,
        { OR: [{ district: { number: { in: districtNumbers } } }, { districtId: null }] },
      ];
    }
  }

  if (category) {
    const categories = category
      .split(",")
      .map((k) => k.trim())
      .filter(isCategoryValue);
    if (categories.length > 0) {
      where.category = { in: categories };
    }
  }

  // Invalid dates are ignored instead of making Prisma throw
  const from = parseIsoDate(date);
  if (from) {
    dateFilter.gte = from;
    const to = parseIsoDate(dateTo);
    if (to) {
      dateFilter.lte = to;
    }
  }
  if (Object.keys(dateFilter).length > 0) {
    where.date = dateFilter;
  }

  const actions = await db.action.findMany({
    where,
    include: LIST_INCLUDE,
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });

  // Filter by time of day client-side (based on startTime); supports multiple values (comma-separated)
  let filtered = actions.map(flattenTeams);

  // Hide actions whose start time has already been reached (public view only)
  if (!session || isPublic) {
    const now = new Date();
    filtered = filtered.filter((a) => !hasStarted(a, now));
  }

  if (timeOfDay) {
    const timesOfDay = timeOfDay.split(",");
    filtered = filtered.filter((a) => {
      const hour = parseInt(a.startTime.split(":")[0], 10);
      return timesOfDay.some((tz) => {
        if (tz === "morning") return hour < 10;
        if (tz === "daytime") return hour >= 10 && hour < 16;
        if (tz === "evening") return hour >= 16;
        return false;
      });
    });
  }

  if (!session || isPublic) {
    return NextResponse.json(filtered.map(publicView));
  }

  return NextResponse.json(filtered);
}

// POST: Create new action (authenticated)
export async function POST(req: NextRequest) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  try {
    const body: unknown = await req.json();
    const validated = actionSchema.parse(body);

    // Geocode address if no coordinates provided
    let latitude = validated.latitude;
    let longitude = validated.longitude;
    if (!latitude || !longitude) {
      const geo = await geocodeAddress(await getChapterSettings(), validated.address);
      if (geo) {
        latitude = geo.latitude;
        longitude = geo.longitude;
      }
    }

    // Admins and experts may assign any teams (e.g. a topic team plus a
    // local team). Admins may deliberately choose none; for experts, their
    // own team is set if nothing is selected.
    let teamIds = normalizeTeamIds(validated.teamIds);
    if (teamIds.length === 0 && !isAdmin(session.user) && session.user.teamIds?.length > 0) {
      teamIds = [session.user.teamIds[0]];
    }
    if (!(await teamsExist(db, teamIds))) {
      return apiError("unknownTeam", 400);
    }
    if (!(await districtExists(db, validated.districtId))) {
      return apiError("unknownDistrict", 400);
    }

    const action = await db.action.create({
      data: {
        chapterId: db.chapterId,
        title: validated.title,
        description: validated.description ?? null,
        date: new Date(validated.date),
        startTime: validated.startTime,
        endTime: validated.endTime,
        address: validated.address,
        latitude,
        longitude,
        districtId: validated.districtId,
        category: validated.category,
        contactName: validated.contactName,
        contactEmail: validated.contactEmail,
        contactPhone: validated.contactPhone,
        maxParticipants: validated.maxParticipants || null,
        createdById: session.user.id,
        teams: { create: teamIds.map((teamId) => ({ teamId })) },
      },
      include: { district: true },
    });

    audit("ACTION_CREATED", session.user.id, { chapterId: db.chapterId, actionId: action.id, teamIds });

    return NextResponse.json(action, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("POST /api/actions", error);
    return apiError("serverError", 500);
  }
}


/**
 * PATCH: set the category of several actions at once.
 *
 * Deliberately without actionSchema and without a date check — past actions
 * must also be recategorizable afterwards. No emails are sent and the status
 * stays unchanged.
 */
export async function PATCH(req: NextRequest) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  try {
    const body: unknown = await req.json();
    const validated = bulkCategorySchema.parse(body);

    // Team isolation: experts may only recategorize actions of their teams or
    // ones they created
    const where: Prisma.ActionWhereInput = {
      ...manageableActionWhere(session.user),
      id: { in: validated.ids },
    };

    const result = await db.action.updateMany({
      where,
      data: { category: validated.category },
    });

    audit("ACTIONS_RECATEGORIZED", session.user.id, { chapterId: db.chapterId, count: result.count, category: validated.category });

    return NextResponse.json({ count: result.count });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("PATCH /api/actions", error);
    return apiError("serverError", 500);
  }
}
