import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireAdmin, requireStaff } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { sendPasswordLink } from "@/lib/password-link";
import { fullName } from "@/lib/person-name";
import { userSchema } from "@/lib/validators";
import { ANONYMOUS_DOMAIN } from "@/lib/anonymize";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@/lib/api-errors";
import { teamsExist } from "@/lib/action-teams";
import { accountDetails, adminUser } from "@/lib/admin-user";
import { currentChapterId, currentDb } from "@/lib/chapter-db";
import { canHaveTeams, isAdmin, STAFF_ROLES } from "@/lib/roles";
import { apiError, validationError } from "@/lib/api-response";

// The order of the full name, as the lists show it
const BY_NAME = [{ firstName: "asc" }, { lastName: "asc" }] satisfies Prisma.UserOrderByWithRelationInput[];

// Experts see active members of their own teams (for each person only the
// shared teams) and all active admins as contacts.
// Editing stays reserved for admins.
async function teamMembers(teamIds: string[]) {
  const chapterId = await currentChapterId();
  const members = await prisma.user.findMany({
    where: {
      active: true,
      // Never volunteers, whatever else is stored about them
      role: { in: STAFF_ROLES },
      NOT: { email: { endsWith: ANONYMOUS_DOMAIN } },
      OR: [{ role: "ADMIN" }, { teams: { some: { chapterId, teamId: { in: teamIds } } } }],
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      platformAdmin: true,
      active: true,
      teams: {
        where: { chapterId, teamId: { in: teamIds } },
        select: { team: { select: { id: true, name: true } } },
      },
    },
    orderBy: BY_NAME,
  });
  return members.map(({ firstName, lastName, ...u }) => ({ ...u, name: fullName({ firstName, lastName }), teams: u.teams.map((ut) => ut.team) }));
}

async function allUsers(group: "staff" | "volunteers") {
  const users = await prisma.user.findMany({
    where: {
      role: group === "staff" ? { in: STAFF_ROLES } : "VOLUNTEER",
      NOT: { email: { endsWith: ANONYMOUS_DOMAIN } },
    },
    include: accountDetails(await currentChapterId()),
    orderBy: group === "staff" ? { createdAt: "desc" } : BY_NAME,
  });

  return users.map(adminUser);
}

// Declared, because TypeScript would drop the admin list from an inferred
// return type: it has every field of the experts' one (see src/lib/api.ts)
type GetResponse = NextResponse<
  Awaited<ReturnType<typeof teamMembers>> | Awaited<ReturnType<typeof allUsers>> | ApiErrorBody
>;

// GET: experts and admins; admins get the volunteers with ?group=volunteers
export async function GET(req: NextRequest): Promise<GetResponse> {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;

  if (!isAdmin(session.user)) {
    return NextResponse.json(await teamMembers(session.user.teamIds ?? []));
  }

  return NextResponse.json(await allUsers(req.nextUrl.searchParams.get("group") === "volunteers" ? "volunteers" : "staff"));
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
    const teamIds = canHaveTeams(validated) ? validated.teamIds : [];

    const db = await currentDb();
    if (!(await teamsExist(db, teamIds))) {
      return apiError("unknownTeam", 400);
    }

    const user = await prisma.user.create({
      data: {
        firstName: validated.firstName,
        lastName: validated.lastName || null,
        email: validated.email,
        password,
        mustChangePassword: true,
        role: validated.role,
        teams: {
          create: teamIds.map((teamId) => ({ chapterId: db.chapterId, teamId })),
        },
      },
      include: accountDetails(db.chapterId),
    });

    audit("USER_CREATED", session.user.id, {
      userId: user.id,
      role: user.role,
      teamIds,
    });

    const invitationSent = await sendPasswordLink(user, session.user.id);

    return NextResponse.json({ ...adminUser(user), invitationSent }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("POST /api/users", error);
    return apiError("serverError", 500);
  }
}

