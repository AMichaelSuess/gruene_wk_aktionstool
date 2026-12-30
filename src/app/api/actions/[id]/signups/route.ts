import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { audit } from "@/lib/audit";
import { hasActionAccess } from "@/lib/action-teams";
import { apiError } from "@/lib/api-response";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const { id } = await params;

  const action = await db.action.findUnique({
    where: { id },
    select: { createdById: true, teams: { select: { teamId: true } } },
  });

  if (!action) {
    return apiError("actionNotFound", 404);
  }

  if (!hasActionAccess(session.user, action)) {
    audit("ACCESS_DENIED", session.user.id, { chapterId: db.chapterId, actionId: id, route: "GET /api/actions/[id]/signups" });
    return apiError("forbidden", 403);
  }

  // Explicit fields: the cancel token is a volunteer's credential and must
  // not leave the server
  const signups = await db.signup.findMany({
    where: { actionId: id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      signalName: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(signups);
}
