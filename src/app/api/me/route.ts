import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/require-role";
import { currentChapterId } from "@/lib/chapter-db";
import { prisma } from "@/lib/db";
import { findMember } from "@/lib/members";
import { isStaff } from "@/lib/roles";
import { audit, logServerError } from "@/lib/audit";
import { accountSchema } from "@/lib/validators";
import { fullName } from "@/lib/person-name";
import { deleteAccount } from "@/lib/delete-account";
import { apiError, validationError } from "@/lib/api-response";

/**
 * GET: own account data. Also fills in the signup form, so it includes the
 * contact details.
 */
export async function GET() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  const user = await findMember(await currentChapterId(), { id: session.user.id });
  if (!user) {
    return apiError("unauthorized", 401);
  }
  const { firstName, lastName, phone, signalName, email, role } = user;
  return NextResponse.json({
    firstName,
    lastName,
    phone,
    signalName,
    email,
    role,
    platformAdmin: user.platformAdmin,
    mustChangePassword: isStaff(user) && user.mustChangePassword,
    name: fullName(user),
  });
}

// PATCH: change own name and contact details. Only admins change email (login) and role.
export async function PATCH(req: NextRequest) {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("invalidRequest", 400);
  }

  const parsed = accountSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(parsed.error);
  }

  const data = {
    firstName: parsed.data.firstName,
    lastName: parsed.data.lastName || null,
    phone: parsed.data.phone || null,
    signalName: parsed.data.signalName || null,
  };
  try {
    await prisma.user.update({ where: { id: session.user.id }, data });
    audit("USER_UPDATED", session.user.id, { chapterId: null, userId: session.user.id, fields: Object.keys(data) });
    return NextResponse.json(data);
  } catch (error) {
    logServerError("PATCH /api/me", error);
    return apiError("serverError", 500);
  }
}

// DELETE: own account, only for people who are volunteers in every chapter. The roles
// in the database decide, not the one in the session, which can be a few minutes old. Signups stay:
// they belong to the action and are deleted 72 hours after it.
export async function DELETE() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  try {
    const result = await deleteAccount(session.user.id, { platformAdmin: false, memberships: { some: {}, every: { role: "VOLUNTEER" } } });
    if (result === "notFound") return apiError("unauthorized", 401);
    if (result === "conditionNotMet") return apiError("staffCannotDeleteSelf", 403);
    audit("USER_DELETED", session.user.id, { chapterId: null, userId: session.user.id, anonymized: result === "anonymized", self: true });
    return NextResponse.json({ message: "Account deleted" });
  } catch (error) {
    logServerError("DELETE /api/me", error);
    return apiError("serverError", 500);
  }
}
