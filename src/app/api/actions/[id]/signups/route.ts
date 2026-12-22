import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { hasActionAccess } from "@/lib/aktion-teams";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const { id } = await params;

  const action = await prisma.action.findUnique({
    where: { id },
    select: { createdById: true, teams: { select: { teamId: true } } },
  });

  if (!action) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  if (!hasActionAccess(session.user, action)) {
    audit("ACCESS_DENIED", session.user.id, { actionId: id, route: "GET /api/actions/[id]/signups" });
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  // Explicit fields: the cancel token is a volunteer's credential and must
  // not leave the server
  const signups = await prisma.signup.findMany({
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
