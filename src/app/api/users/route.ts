import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireStaff } from "@/lib/require-role";
import { audit, logServerError } from "@/lib/audit";
import { sendInvitation } from "@/lib/password-link";
import { fullName } from "@/lib/person-name";
import { userSchema } from "@/lib/validators";
import { ZodError } from "zod";
import type { ApiErrorBody } from "@/lib/api-errors";
import { teamsExist } from "@/lib/action-teams";
import { adminUsers, findAdminUser, nameInChapter } from "@/lib/admin-user";
import { currentDb, type ChapterDb } from "@/lib/chapter-db";
import { asStoredMember, createMember, findAccount, inviteAccount, MANAGED_IN_CHAPTER } from "@/lib/members";
import { canHaveTeams, isAdmin, STAFF_ROLES } from "@/lib/roles";
import { apiError, validationError } from "@/lib/api-response";
import type { Prisma } from "@prisma/client";

// The order of the full name, as the lists show it
const BY_NAME = [{ user: { firstName: "asc" } }, { user: { lastName: "asc" } }] satisfies Prisma.MembershipOrderByWithRelationInput[];

// Experts see active members of their own teams (for each person only the
// shared teams) and all active admins as contacts.
// Editing stays reserved for admins.
async function teamMembers(db: ChapterDb, teamIds: string[]) {
  const members = await db.membership.findMany({
    where: {
      ...MANAGED_IN_CHAPTER,
      active: true,
      // Never volunteers, whatever else is stored about them
      role: { in: STAFF_ROLES },
      OR: [{ role: "ADMIN" }, { teams: { some: { teamId: { in: teamIds } } } }],
    },
    select: {
      role: true,
      active: true,
      invitedFirstName: true,
      invitedLastName: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      teams: {
        where: { teamId: { in: teamIds } },
        select: { team: { select: { id: true, name: true } } },
      },
    },
    orderBy: BY_NAME,
  });
  return members.map(({ user, role, active, teams, ...invited }) => ({
    id: user.id,
    name: fullName(nameInChapter(invited, user)),
    email: user.email,
    role,
    active,
    teams: teams.map(({ team }) => team),
  }));
}

const allUsers = (db: ChapterDb, group: "staff" | "volunteers") =>
  adminUsers(
    db,
    group === "staff"
      ? { where: { role: { in: STAFF_ROLES } }, orderBy: { createdAt: "desc" } }
      : { where: { role: "VOLUNTEER" }, orderBy: BY_NAME }
  );

// Declared, because TypeScript would drop the admin list from an inferred
// return type: it has every field of the experts' one (see src/lib/api.ts)
type GetResponse = NextResponse<
  Awaited<ReturnType<typeof teamMembers>> | Awaited<ReturnType<typeof allUsers>> | ApiErrorBody
>;

// GET: experts and admins; admins get the volunteers with ?group=volunteers
export async function GET(req: NextRequest): Promise<GetResponse> {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  if (!isAdmin(session.user)) {
    return NextResponse.json(await teamMembers(db, session.user.teamIds ?? []));
  }

  return NextResponse.json(await allUsers(db, req.nextUrl.searchParams.get("group") === "volunteers" ? "volunteers" : "staff"));
}

/**
 * POST: invites someone to manage actions in the chapter. An address that already has an
 * account from another chapter gets a membership, not a second account. The answer is the
 * same either way, so nobody learns here who is active elsewhere.
 */
export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const body: unknown = await req.json();
    const validated = userSchema.parse(body);
    const db = await currentDb();

    const account = await findAccount({ email: validated.email });
    if (account?.platformAdmin) return apiError("isPlatformAdmin", 400);
    if (asStoredMember(account, db.chapterId)) {
      return apiError("emailTaken", 400);
    }

    // Admins have access to all teams through their role, memberships would be meaningless
    const teamIds = canHaveTeams(validated) ? validated.teamIds : [];
    if (!(await teamsExist(db, teamIds))) {
      return apiError("unknownTeam", 400);
    }

    const person = {
      firstName: validated.firstName,
      lastName: validated.lastName || null,
      email: validated.email,
      role: validated.role,
      teamIds,
    };
    const member = account ? await inviteAccount(db.chapterId, account, person) : await createMember(db.chapterId, person);

    audit(account ? "MEMBERSHIP_CREATED" : "USER_CREATED", session.user.id, {
      userId: member.id,
      role: member.role,
      teamIds,
    });

    const invitationSent = await sendInvitation(member, session.user.id);

    const user = await findAdminUser(db, member.id);
    if (!user) return apiError("userNotFound", 404);
    return NextResponse.json({ ...user, invitationSent }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("POST /api/users", error);
    return apiError("serverError", 500);
  }
}
