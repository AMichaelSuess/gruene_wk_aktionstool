import { after, NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { mayManageAccount, requireAdmin } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { userUpdateSchema } from "@/lib/validators";
import { sendEmail } from "@/lib/email";
import { getChapterSettings } from "@/lib/chapter-settings";
import { emailChangedEmail } from "@/lib/email-templates";
import { activityFields } from "@/lib/account-cleanup";
import { teamsExist } from "@/lib/action-teams";
import { accountDetails, adminUser } from "@/lib/admin-user";
import { currentChapterId, currentDb } from "@/lib/chapter-db";
import { deleteAccount } from "@/lib/delete-account";
import { toLocale } from "@/lib/language";
import { sendPasswordLink } from "@/lib/password-link";
import { canHaveTeams, isStaff } from "@/lib/roles";
import { ZodError } from "zod";
import { apiError, validationError } from "@/lib/api-response";

// GET: one person, for the edit page
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  const user = await prisma.user.findUnique({ where: { id: (await params).id }, include: accountDetails(await currentChapterId()) });
  return user ? NextResponse.json(adminUser(user)) : apiError("userNotFound", 404);
}

/**
 * PUT: change a person. A volunteer who becomes an expert or admin has no
 * password yet and gets a link to choose one; an expert or admin who becomes a
 * volunteer loses password and teams. Both ends all sessions, because the two
 * log in differently.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    const body = (await req.json()) as Record<string, unknown>;
    // The ID comes from the path, never from the body
    const validated = userUpdateSchema.parse({ ...body, id });

    // Removing one's own admin role or deactivating oneself could lock out the
    // last admin. Since the acting person is an active admin themselves, at
    // least one admin always remains this way.
    const losesAdminRole = validated.role !== undefined && validated.role !== "ADMIN";
    if (validated.id === session.user.id && (losesAdminRole || validated.active === false)) {
      return apiError("cannotChangeOwnRole", 400);
    }

    const current = await prisma.user.findUnique({
      where: { id: validated.id },
      select: { email: true, role: true, active: true, platformAdmin: true },
    });
    if (!current) {
      return apiError("userNotFound", 404);
    }
    if (!(await mayManageAccount(session, current))) {
      audit("ACCESS_DENIED", session.user.id, { userId: id, route: "PUT /api/users/[id]" });
      return apiError("platformAdminProtected", 403);
    }
    const emailChanged = validated.email !== undefined && validated.email !== current.email;

    if (emailChanged && (await prisma.user.findUnique({ where: { email: validated.email }, select: { id: true } }))) {
      return apiError("emailTaken", 400);
    }

    const role = validated.role ?? current.role;
    const promoted = isStaff({ role }) && !isStaff(current);
    const demoted = !isStaff({ role }) && isStaff(current);

    const updateData: Prisma.UserUpdateInput = {};
    if (validated.firstName !== undefined) updateData.firstName = validated.firstName;
    if (validated.lastName !== undefined) updateData.lastName = validated.lastName || null;
    if (validated.email !== undefined) updateData.email = validated.email;
    if (validated.role !== undefined) updateData.role = validated.role;
    // The right belongs to an admin: who becomes one again later doesn't get it back
    if (current.platformAdmin && role !== "ADMIN") updateData.platformAdmin = false;
    if (validated.active !== undefined) updateData.active = validated.active;
    // The address is part of the login: a change ends all sessions of the person
    // and makes them confirm the login by email again, also in trusted browsers
    if (emailChanged || promoted || demoted) updateData.sessionVersion = { increment: 1 };
    if (promoted) {
      updateData.password = null;
      updateData.mustChangePassword = true;
    }
    if (demoted) {
      updateData.password = null;
      updateData.mustChangePassword = false;
      updateData.passwordTokens = { deleteMany: {} };
      // Starts the 12 months after which inactive volunteer accounts are deleted
      Object.assign(updateData, activityFields());
    }

    // Only experts have team memberships: when someone gets another role, they
    // disappear; team data for people who can't have any is ignored
    const db = await currentDb();
    let teamIds = validated.teamIds;
    if (!canHaveTeams({ role }) && (validated.role !== undefined || teamIds !== undefined)) teamIds = [];
    if (teamIds !== undefined) {
      if (!(await teamsExist(db, teamIds))) return apiError("unknownTeam", 400);
      updateData.teams = {
        deleteMany: { chapterId: db.chapterId },
        create: teamIds.map((teamId: string) => ({ team: { connect: { id: teamId, chapterId: db.chapterId } } })),
      };
    }

    const user = await prisma.user.update({
      // Fails if the role changed in the meantime: what has to happen to password
      // and sessions, and who may do it, depends on it
      where: { id: validated.id, role: current.role, platformAdmin: current.platformAdmin },
      data: updateData,
      include: accountDetails(db.chapterId),
    });

    // Field names only (never the values of name or email)
    audit("USER_UPDATED", session.user.id, {
      userId: user.id,
      fields: Object.keys(updateData),
      role: validated.role,
      active: validated.active,
      teamIds,
    });

    // So nobody's login changes behind their back. Never contains the new
    // address. Inactive accounts can't log in and get no mail.
    after(async () => {
      try {
        if (emailChanged && current.active) {
          const chapter = await getChapterSettings();
          const mail = emailChangedEmail(toLocale(user.locale) ?? chapter.defaultLocale, chapter, user.firstName);
          await sendEmail({ chapter, to: current.email, ...mail, type: "ACCOUNT_NOTICE" });
        }
      } catch (error) {
        logServerError("PUT /api/users/[id]", error);
      }
    });

    // Inactive accounts get no mail; the edit page can send the link later
    const passwordLink = !promoted
      ? ("notNeeded" as const)
      : !user.active
        ? ("inactive" as const)
        : (await sendPasswordLink(user, session.user.id))
          ? ("sent" as const)
          : ("failed" as const);

    return NextResponse.json({ ...adminUser(user), passwordLink });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("PUT /api/users/[id]", error);
    return apiError("serverError", 500);
  }
}

// DELETE: delete a person, or anonymize them if they created actions (src/lib/delete-account.ts)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  const { id } = await params;

  if (id === session.user.id) {
    return apiError("cannotDeleteSelf", 400);
  }

  try {
    const target = await prisma.user.findUnique({ where: { id }, select: { role: true, platformAdmin: true } });
    if (!target) return apiError("userNotFound", 404);
    if (!(await mayManageAccount(session, target))) {
      audit("ACCESS_DENIED", session.user.id, { userId: id, route: "DELETE /api/users/[id]" });
      return apiError("platformAdminProtected", 403);
    }
    // Not if the person became a platform admin just now
    const result = await deleteAccount(id, { platformAdmin: target.platformAdmin });
    if (result === "notFound" || result === "conditionNotMet") return apiError("userNotFound", 404);
    const anonymized = result === "anonymized";
    audit("USER_DELETED", session.user.id, { userId: id, anonymized });
    return NextResponse.json({ anonymized });
  } catch (error) {
    logServerError("DELETE /api/users/[id]", error);
    return apiError("serverError", 500);
  }
}
