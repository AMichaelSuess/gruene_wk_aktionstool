import { after, NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { isActingPlatformAdmin, mayManageAccount, requireAdmin } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { userUpdateSchema } from "@/lib/validators";
import { sendEmail } from "@/lib/email";
import { getChapterSettings } from "@/lib/chapter-settings";
import { emailChangedEmail } from "@/lib/email-templates";
import { teamsExist } from "@/lib/action-teams";
import { findAdminUser, isPending, nameInChapter } from "@/lib/admin-user";
import { currentDb } from "@/lib/chapter-db";
import { endMembership } from "@/lib/delete-account";
import { toLocale } from "@/lib/language";
import { afterDemotion, findAccount, findMember, hasOwnPassword, lockAccount } from "@/lib/members";
import { sendInvitation } from "@/lib/password-link";
import { canHaveTeams, isStaff } from "@/lib/roles";
import { ZodError } from "zod";
import { apiError, validationError } from "@/lib/api-response";

// GET: one person, for the edit page
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  const user = await findAdminUser(await currentDb(), (await params).id);
  return user ? NextResponse.json(user) : apiError("userNotFound", 404);
}

/** Someone else changed the role in the meantime: what has to happen depends on it */
class ChangedMeanwhileError extends Error {}

/**
 * PUT: change a member of the chapter. A volunteer who becomes an expert or admin
 * gets a link to choose a password, if they have none yet; an expert or admin who
 * becomes a volunteer loses the teams, and the password if they need it in no other
 * chapter. Both ends all sessions, because the two log in differently.
 *
 * Name and address belong to the account: while the person belongs to other chapters,
 * too, only platform admins change them.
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

    const db = await currentDb();
    const { chapterId } = db;
    const current = await findMember(chapterId, { id: validated.id });
    const membership = current?.memberships.find((m) => m.chapterId === chapterId);
    if (!current || !membership) {
      return apiError("userNotFound", 404);
    }
    if (!(await mayManageAccount(session, current))) {
      audit("ACCESS_DENIED", session.user.id, { userId: id, route: "PUT /api/users/[id]" });
      return apiError("platformAdminProtected", 403);
    }

    const shown = nameInChapter(membership, current);
    const newName = { firstName: validated.firstName ?? shown.firstName, lastName: validated.lastName === undefined ? shown.lastName : validated.lastName || null };
    const nameChanged = newName.firstName !== shown.firstName || newName.lastName !== shown.lastName;
    const emailChanged = validated.email !== undefined && validated.email !== current.email;

    // Until the person has been here, admins only see and change the name they typed
    const pending = isPending(membership);
    const changesAccount = emailChanged || (nameChanged && !pending);
    if (changesAccount && current.memberships.length > 1 && !(await isActingPlatformAdmin(session))) {
      return apiError("accountInOtherChapter", 403);
    }
    if (emailChanged && (await findAccount({ email: validated.email! }))) {
      return apiError("emailTaken", 400);
    }

    const role = validated.role ?? current.role;
    const promoted = isStaff({ role }) && !isStaff(current);
    const demoted = !isStaff({ role }) && isStaff(current);

    // Only experts have team memberships: when someone gets another role, they
    // disappear; team data for people who can't have any is ignored
    let teamIds = validated.teamIds;
    if (!canHaveTeams({ role }) && (validated.role !== undefined || teamIds !== undefined)) teamIds = [];
    if (teamIds !== undefined && !(await teamsExist(db, teamIds))) return apiError("unknownTeam", 400);

    const membershipData = {
      ...(validated.role !== undefined ? { role } : {}),
      ...(validated.active !== undefined ? { active: validated.active } : {}),
      ...(nameChanged && pending ? { invitedFirstName: newName.firstName, invitedLastName: newName.lastName } : {}),
    } satisfies Prisma.MembershipUpdateManyMutationInput;
    const accountData = {
      ...(nameChanged && !pending ? newName : {}),
      ...(emailChanged ? { email: validated.email } : {}),
      // The address is part of the login: a change ends all sessions of the person
      // and makes them confirm the login by email again, also in trusted browsers
      ...(emailChanged || promoted ? { sessionVersion: { increment: 1 } } : {}),
      ...(promoted && !hasOwnPassword(current) ? { password: null, mustChangePassword: true } : {}),
    } satisfies Prisma.UserUpdateInput;

    await prisma.$transaction(async (tx) => {
      if (!(await lockAccount(tx, { id: current.id, email: current.email }))) throw new ChangedMeanwhileError();
      const key = { chapterId, userId: current.id };
      // Fails if the role changed in the meantime: what has to happen to password
      // and sessions, and who may do it, depends on it
      const { count } = await tx.membership.updateMany({
        where: { ...key, role: current.role, user: { platformAdmin: current.platformAdmin } },
        data: membershipData,
      });
      if (count !== 1) throw new ChangedMeanwhileError();
      if (teamIds !== undefined) {
        await tx.userTeam.deleteMany({ where: key });
        await tx.userTeam.createMany({ data: teamIds.map((teamId) => ({ ...key, teamId })) });
      }
      if (Object.keys(accountData).length > 0) await tx.user.update({ where: { id: current.id }, data: accountData });
      if (demoted) {
        await tx.passwordToken.deleteMany({ where: key });
        await afterDemotion(tx, current.id);
      } else if (current.platformAdmin && role !== "ADMIN" && (await tx.membership.count({ where: { userId: current.id, role: "ADMIN" } })) === 0) {
        // The right belongs to an admin: who becomes one again later doesn't get it back
        await tx.user.update({ where: { id: current.id }, data: { platformAdmin: false } });
      }
    });

    // Field names only (never the values of name or email)
    audit("USER_UPDATED", session.user.id, {
      userId: current.id,
      fields: [...Object.keys(membershipData), ...Object.keys(accountData), ...(teamIds !== undefined ? ["teams"] : [])],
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
          const mail = emailChangedEmail(toLocale(current.locale) ?? chapter.defaultLocale, chapter, accountData.firstName ?? current.firstName);
          await sendEmail({ chapter, to: current.email, ...mail, type: "ACCOUNT_NOTICE" });
        }
      } catch (error) {
        logServerError("PUT /api/users/[id]", error);
      }
    });

    const updated = await findMember(chapterId, { id: current.id });
    const user = await findAdminUser(db, current.id);
    if (!updated || !user) return apiError("userNotFound", 404);

    // Inactive accounts get no mail; the edit page can send the link later
    const passwordLink = !promoted
      ? ("notNeeded" as const)
      : !updated.active
        ? ("inactive" as const)
        : (await sendInvitation(updated, session.user.id))
          ? ("sent" as const)
          : ("failed" as const);

    return NextResponse.json({ ...user, passwordLink });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("PUT /api/users/[id]", error);
    return apiError("serverError", 500);
  }
}

// DELETE: takes a person out of the chapter; the account ends with its last membership (src/lib/delete-account.ts)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  const { id } = await params;

  if (id === session.user.id) {
    return apiError("cannotDeleteSelf", 400);
  }

  try {
    const { chapterId } = await currentDb();
    const target = await findMember(chapterId, { id });
    if (!target) return apiError("userNotFound", 404);
    if (!(await mayManageAccount(session, target))) {
      audit("ACCESS_DENIED", session.user.id, { userId: id, route: "DELETE /api/users/[id]" });
      return apiError("platformAdminProtected", 403);
    }
    // Not if the person got another role or became a platform admin just now
    const result = await endMembership(chapterId, id, { role: target.role, user: { platformAdmin: target.platformAdmin } });
    if (result === "notFound" || result === "conditionNotMet") return apiError("userNotFound", 404);
    // The log says what happened to the account, the answer doesn't: it could show that there are other chapters
    audit("USER_DELETED", session.user.id, { userId: id, result });
    return NextResponse.json({ message: "Member removed" });
  } catch (error) {
    logServerError("DELETE /api/users/[id]", error);
    return apiError("serverError", 500);
  }
}
