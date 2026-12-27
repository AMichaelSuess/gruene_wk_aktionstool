import { after, NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { userUpdateSchema } from "@/lib/validators";
import { sendEmail } from "@/lib/email";
import { emailChangedEmail, passwordResetEmail } from "@/lib/email-templates";
import { ANONYMOUS_DOMAIN, ANONYMOUS_NAME } from "@/lib/anonymize";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { ZodError } from "zod";
import { apiError, validationError } from "@/lib/api-response";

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
      select: { email: true, role: true, active: true },
    });
    if (!current) {
      return apiError("userNotFound", 404);
    }
    const emailChanged = validated.email !== undefined && validated.email !== current.email;
    const passwordChanged = validated.password !== undefined;

    const updateData: Prisma.UserUpdateInput = {};
    if (validated.name !== undefined) updateData.name = validated.name;
    if (validated.email !== undefined) updateData.email = validated.email;
    if (validated.role !== undefined) updateData.role = validated.role;
    if (validated.active !== undefined) updateData.active = validated.active;
    if (validated.password !== undefined) {
      updateData.password = await bcrypt.hash(validated.password, 12);
      // The admin knows this password, so the person chooses their own first
      if (validated.id !== session.user.id) updateData.mustChangePassword = true;
    }
    // Both are part of the login: a change ends all sessions of the person and
    // makes them confirm the login by email again, also in trusted browsers
    if (passwordChanged || emailChanged) updateData.sessionVersion = { increment: 1 };

    // Admins have no team memberships: when someone becomes admin, they disappear;
    // team data for existing admins is ignored
    let teamIds = validated.teamIds;
    if (validated.role === "ADMIN") teamIds = [];
    if (validated.role === undefined && teamIds !== undefined && current.role === "ADMIN") teamIds = [];
    if (teamIds !== undefined) {
      updateData.teams = {
        deleteMany: {},
        create: teamIds.map((teamId: string) => ({ teamId })),
      };
    }

    const user = await prisma.user.update({
      where: { id: validated.id },
      data: updateData,
      include: { teams: { include: { team: true } } },
    });

    // Field names only (never the values of name, email or password)
    audit("USER_UPDATED", session.user.id, {
      userId: user.id,
      fields: Object.keys(updateData),
      role: validated.role,
      active: validated.active,
      teamIds,
    });

    // So nobody's login changes behind their back. Never contains the password
    // or the new address. Inactive accounts can't log in and get no mail.
    after(async () => {
      try {
        if (emailChanged && current.active) {
          await sendEmail({ to: current.email, ...emailChangedEmail(user.name), type: "ACCOUNT_NOTICE" });
        }
        if (passwordChanged && user.active) {
          await sendEmail({ to: user.email, ...passwordResetEmail(user.name), type: "ACCOUNT_NOTICE" });
        }
      } catch (error) {
        logServerError("PUT /api/users/[id]", error);
      }
    });

    const { password: _, ...sanitized } = user;
    return NextResponse.json({ ...sanitized, teams: sanitized.teams.map((ut) => ut.team) });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("PUT /api/users/[id]", error);
    return apiError("serverError", 500);
  }
}

/**
 * DELETE: delete a person. Without created actions the account is really
 * deleted. If they created actions, these point to them; then name, email
 * and password are made unrecognizable, teams removed and the account
 * deactivated (GDPR: personal data gone, actions stay).
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  const { id } = await params;

  if (id === session.user.id) {
    return apiError("cannotDeleteSelf", 400);
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, _count: { select: { actions: true } } },
    });
    if (!user) {
      return apiError("userNotFound", 404);
    }

    if (user._count.actions === 0) {
      await prisma.user.delete({ where: { id } });
      audit("USER_DELETED", session.user.id, { userId: id, anonymized: false });
      return NextResponse.json({ anonymized: false });
    }

    // Unusable password: hash of a random value nobody knows
    const password = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
    await prisma.user.update({
      where: { id },
      data: {
        name: ANONYMOUS_NAME,
        email: `${id}${ANONYMOUS_DOMAIN}`,
        password,
        role: "EXPERT",
        active: false,
        sessionVersion: { increment: 1 },
        teams: { deleteMany: {} },
      },
    });
    audit("USER_DELETED", session.user.id, { userId: id, anonymized: true });
    return NextResponse.json({ anonymized: true });
  } catch (error) {
    logServerError("DELETE /api/users/[id]", error);
    return apiError("serverError", 500);
  }
}
