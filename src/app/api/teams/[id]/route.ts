import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { isMissingRow } from "@/lib/prisma-errors";
import { z } from "zod";
import { districtExists } from "@/lib/action-teams";
import { teamSchema } from "@/lib/validators";
import { audit, logServerError } from "@/lib/audit";
import { apiError, validationError } from "@/lib/api-response";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  try {
    const { id: pathId } = await params;
    // The ID comes from the path, never from the body
    const parsed = teamSchema.extend({ id: z.string().min(1) }).safeParse({ ...((await req.json()) as Record<string, unknown>), id: pathId });
    if (!parsed.success) {
      return validationError(parsed.error);
    }
    const { id, name, districtId } = parsed.data;

    if (!(await districtExists(db, districtId))) {
      return apiError("unknownDistrict", 400);
    }

    const team = await db.team.update({
      where: { id },
      data: {
        name,
        districtId: districtId || null,
      },
      include: { district: true },
    });

    audit("TEAM_UPDATED", session.user.id, { chapterId: db.chapterId, teamId: id });

    return NextResponse.json(team);
  } catch (error) {
    if (isMissingRow(error)) return apiError("teamNotFound", 404);
    logServerError("PUT /api/teams/[id]", error);
    return apiError("serverError", 500);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const { id } = await params;

  // Check if team has users or actions
  const team = await db.team.findUnique({
    where: { id },
    include: { _count: { select: { members: true, actions: true } } },
  });

  if (!team) return apiError("teamNotFound", 404);
  if (team._count.members > 0 || team._count.actions > 0) {
    return apiError("teamInUse", 400);
  }

  await db.team.delete({ where: { id } });
  audit("TEAM_DELETED", session.user.id, { chapterId: db.chapterId, teamId: id });
  return NextResponse.json({ message: "Team deleted" });
}
