import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { userSchema } from "@/lib/validators";
import { ANONYMOUS_DOMAIN } from "@/lib/anonymize";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@/lib/api-errors";
import { apiError, validationError } from "@/lib/api-response";

// Expert*innen sehen aktive Mitglieder ihrer eigenen Teams (bei jeder Person nur
// die gemeinsamen Teams) und alle aktiven Admins als Ansprechpersonen.
// Bearbeiten bleibt Admins vorbehalten.
async function teamMembers(teamIds: string[]) {
  const members = await prisma.user.findMany({
    where: {
      active: true,
      NOT: { email: { endsWith: ANONYMOUS_DOMAIN } },
      OR: [{ role: "ADMIN" }, { teams: { some: { teamId: { in: teamIds } } } }],
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      teams: {
        where: { teamId: { in: teamIds } },
        select: { team: { select: { id: true, name: true } } },
      },
    },
    orderBy: { name: "asc" },
  });
  return members.map((u) => ({ ...u, teams: u.teams.map((ut) => ut.team) }));
}

async function allUsers() {
  const users = await prisma.user.findMany({
    where: { NOT: { email: { endsWith: ANONYMOUS_DOMAIN } } },
    include: { teams: { include: { team: true } }, _count: { select: { actions: true } } },
    orderBy: { createdAt: "desc" },
  });

  return users.map(({ password: _, ...user }) => ({
    ...user,
    teams: user.teams.map((ut) => ut.team),
  }));
}

// Declared, because TypeScript would drop the admin list from an inferred
// return type: it has every field of the experts' one (see src/lib/api.ts)
type GetResponse = NextResponse<
  Awaited<ReturnType<typeof teamMembers>> | Awaited<ReturnType<typeof allUsers>> | ApiErrorBody
>;

export async function GET(): Promise<GetResponse> {
  const session = await auth();
  if (!session) {
    return apiError("unauthorized", 401);
  }

  if (session.user.role !== "ADMIN") {
    return NextResponse.json(await teamMembers(session.user.teamIds ?? []));
  }

  return NextResponse.json(await allUsers());
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") {
    return apiError("unauthorized", 401);
  }

  try {
    const body: unknown = await req.json();
    const validated = userSchema.parse(body);

    const existingUser = await prisma.user.findUnique({
      where: { email: validated.email },
    });

    if (existingUser) {
      return apiError("emailTaken", 400);
    }

    const hashedPassword = await bcrypt.hash(validated.password, 12);
    // Admins haben ueber ihre Rolle Zugriff auf alle Teams, Mitgliedschaften waeren bedeutungslos
    const teamIds = validated.role === "ADMIN" ? [] : (validated.teamIds ?? []);

    const user = await prisma.user.create({
      data: {
        name: validated.name,
        email: validated.email,
        password: hashedPassword,
        role: validated.role,
        teams: {
          create: teamIds.map((teamId) => ({ teamId })),
        },
      },
      include: { teams: { include: { team: true } } },
    });

    audit("USER_CREATED", session.user.id, {
      userId: user.id,
      role: user.role,
      teamIds,
    });

    const { password: _, ...sanitized } = user;
    return NextResponse.json(
      { ...sanitized, teams: sanitized.teams.map((ut) => ut.team) },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("POST /api/users", error);
    return apiError("serverError", 500);
  }
}

