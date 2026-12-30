import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireAdmin, requireStaff } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { districtExists } from "@/lib/action-teams";
import { teamSchema } from "@/lib/validators";
import { audit, logServerError } from "@/lib/audit";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@/lib/api-errors";
import { isAdmin } from "@/lib/roles";
import { apiError, validationError } from "@/lib/api-response";

// All teams. For the team selection on actions, ID and name are enough (experts
// may also assign actions to other teams, e.g. topic team + local team);
// admins get the district and the number of members/actions for managing them.
const NAME_SELECT = { id: true, name: true } satisfies Prisma.TeamSelect;
const ADMIN_INCLUDE = {
  district: true,
  _count: { select: { members: true, actions: true } },
} satisfies Prisma.TeamInclude;

// Declared, because TypeScript would drop the admin list from an inferred
// return type: it has every field of the other one (see src/lib/api.ts)
type GetResponse = NextResponse<
  | Prisma.TeamGetPayload<{ select: typeof NAME_SELECT }>[]
  | Prisma.TeamGetPayload<{ include: typeof ADMIN_INCLUDE }>[]
  | ApiErrorBody
>;

export async function GET(): Promise<GetResponse> {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  if (!isAdmin(session.user)) {
    const teams = await db.team.findMany({
      select: NAME_SELECT,
      orderBy: { name: "asc" },
    });
    return NextResponse.json(teams);
  }

  const teams = await db.team.findMany({
    include: ADMIN_INCLUDE,
    orderBy: { name: "asc" },
  });

  return NextResponse.json(teams);
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  try {
    const body: unknown = await req.json();
    const validated = teamSchema.parse(body);

    if (!(await districtExists(db, validated.districtId))) {
      return apiError("unknownDistrict", 400);
    }

    const team = await db.team.create({
      data: {
        chapterId: db.chapterId,
        name: validated.name,
        districtId: validated.districtId || null,
      },
      include: { district: true },
    });

    audit("TEAM_CREATED", session.user.id, { chapterId: db.chapterId, teamId: team.id });

    return NextResponse.json(team, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("POST /api/teams", error);
    return apiError("serverError", 500);
  }
}

