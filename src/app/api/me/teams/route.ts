import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { prisma } from "@/lib/db";

export async function GET() {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;

  const userTeams = await prisma.userTeam.findMany({
    where: { userId: session.user.id },
    include: { team: { select: { id: true, name: true } } },
  });

  return NextResponse.json(userTeams.map((ut) => ut.team));
}
