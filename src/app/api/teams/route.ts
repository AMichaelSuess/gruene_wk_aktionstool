import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { teamSchema } from "@/lib/validators";
import { logServerError } from "@/lib/audit";

// Alle Teams. Fuer die Team-Auswahl bei Aktionen reichen ID und Name (Experts
// duerfen Aktionen auch fremden Teams zuordnen, z. B. Themen-Team + Bezirks-Team);
// Admins bekommen fuer die Verwaltung Wahlkreis und Anzahl Mitglieder/Aktionen.
const NAME_SELECT = { id: true, name: true } satisfies Prisma.TeamSelect;
const ADMIN_INCLUDE = {
  wahlkreis: true,
  _count: { select: { members: true, aktionen: true } },
} satisfies Prisma.TeamInclude;

// Declared, because TypeScript would drop the admin list from an inferred
// return type: it has every field of the other one (see src/lib/api.ts)
type GetResponse = NextResponse<
  | Prisma.TeamGetPayload<{ select: typeof NAME_SELECT }>[]
  | Prisma.TeamGetPayload<{ include: typeof ADMIN_INCLUDE }>[]
  | { error: string }
>;

export async function GET(): Promise<GetResponse> {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  if (session.user.role !== "ADMIN") {
    const teams = await prisma.team.findMany({
      select: NAME_SELECT,
      orderBy: { name: "asc" },
    });
    return NextResponse.json(teams);
  }

  const teams = await prisma.team.findMany({
    include: ADMIN_INCLUDE,
    orderBy: { name: "asc" },
  });

  return NextResponse.json(teams);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  try {
    const body: unknown = await req.json();
    const validated = teamSchema.parse(body);

    const team = await prisma.team.create({
      data: {
        name: validated.name,
        wahlkreisId: validated.wahlkreisId || null,
      },
      include: { wahlkreis: true },
    });

    return NextResponse.json(team, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "ZodError") {
      return NextResponse.json({ error: "Validierungsfehler", details: error }, { status: 400 });
    }
    logServerError("POST /api/teams", error);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}

