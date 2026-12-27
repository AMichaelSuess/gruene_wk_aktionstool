import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { z } from "zod";
import { teamSchema } from "@/lib/validators";
import { logServerError } from "@/lib/audit";
import { apiError, validationError } from "@/lib/api-response";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id: pathId } = await params;
    // The ID comes from the path, never from the body
    const parsed = teamSchema.extend({ id: z.string().min(1) }).safeParse({ ...((await req.json()) as Record<string, unknown>), id: pathId });
    if (!parsed.success) {
      return validationError(parsed.error);
    }
    const { id, name, districtId } = parsed.data;

    const team = await prisma.team.update({
      where: { id },
      data: {
        name,
        districtId: districtId || null,
      },
      include: { district: true },
    });

    return NextResponse.json(team);
  } catch (error) {
    logServerError("PUT /api/teams/[id]", error);
    return apiError("serverError", 500);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  const { id } = await params;

  // Check if team has users or actions
  const team = await prisma.team.findUnique({
    where: { id },
    include: { _count: { select: { members: true, actions: true } } },
  });

  if (team && (team._count.members > 0 || team._count.actions > 0)) {
    return apiError("teamInUse", 400);
  }

  await prisma.team.delete({ where: { id } });
  return NextResponse.json({ message: "Team deleted" });
}
