import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { accountSchema } from "@/lib/validators";
import { fullNameFields, splitName } from "@/lib/person-name";
import { deleteAccount } from "@/lib/delete-account";
import { apiError, validationError } from "@/lib/api-response";

/**
 * GET: own account data. Also fills in the signup form, so it includes the
 * contact details. Accounts from the setup scripts have only the full name.
 */
export async function GET() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      firstName: true,
      lastName: true,
      phone: true,
      signalName: true,
      email: true,
      role: true,
      mustChangePassword: true,
    },
  });
  if (!user) {
    return apiError("unauthorized", 401);
  }
  return NextResponse.json({ ...user, ...(user.firstName ? {} : splitName(user.name)) });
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
    ...fullNameFields(parsed.data),
    phone: parsed.data.phone || null,
    signalName: parsed.data.signalName || null,
  };
  try {
    await prisma.user.update({ where: { id: session.user.id }, data });
    audit("USER_UPDATED", session.user.id, { userId: session.user.id, fields: Object.keys(data) });
    return NextResponse.json(data);
  } catch (error) {
    logServerError("PATCH /api/me", error);
    return apiError("serverError", 500);
  }
}

// DELETE: own account, only for volunteers. The role in the database decides,
// not the one in the session, which can be a few minutes old. Signups stay:
// they belong to the action and are deleted 72 hours after it.
export async function DELETE() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  try {
    const result = await deleteAccount(session.user.id, { role: "VOLUNTEER" });
    if (result === "notFound") return apiError("unauthorized", 401);
    if (result === "conditionNotMet") return apiError("staffCannotDeleteSelf", 403);
    audit("USER_DELETED", session.user.id, { userId: session.user.id, anonymized: result === "anonymized", self: true });
    return NextResponse.json({ message: "Account deleted" });
  } catch (error) {
    logServerError("DELETE /api/me", error);
    return apiError("serverError", 500);
  }
}
