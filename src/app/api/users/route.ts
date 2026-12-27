import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireStaff } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { sendPasswordLink } from "@/lib/password-link";
import { userSchema } from "@/lib/validators";
import { ANONYMOUS_DOMAIN } from "@/lib/anonymize";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@/lib/api-errors";
import { isAdmin } from "@/lib/roles";
import { apiError, validationError } from "@/lib/api-response";

// Experts see active members of their own teams (for each person only the
// shared teams) and all active admins as contacts.
// Editing stays reserved for admins.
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
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;

  if (!isAdmin(session.user)) {
    return NextResponse.json(await teamMembers(session.user.teamIds ?? []));
  }

  return NextResponse.json(await allUsers());
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const body: unknown = await req.json();
    const validated = userSchema.parse(body);

    const existingUser = await prisma.user.findUnique({
      where: { email: validated.email },
    });

    if (existingUser) {
      return apiError("emailTaken", 400);
    }

    // Unusable password: hash of a random value nobody knows. The person
    // chooses their own with the link in the invitation.
    const password = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
    // Admins have access to all teams through their role, memberships would be meaningless
    const teamIds = validated.role === "ADMIN" ? [] : (validated.teamIds ?? []);

    const user = await prisma.user.create({
      data: {
        name: validated.name,
        email: validated.email,
        password,
        mustChangePassword: true,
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

    const invitationSent = await sendPasswordLink(user, session.user.id);

    const { password: _, ...sanitized } = user;
    return NextResponse.json(
      { ...sanitized, teams: sanitized.teams.map((ut) => ut.team), invitationSent },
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

