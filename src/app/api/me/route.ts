import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/require-role";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { accountSchema } from "@/lib/validators";
import { apiError, validationError } from "@/lib/api-response";

// GET: own account data (name, email, whether the password must be changed)
export async function GET() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, mustChangePassword: true },
  });
  if (!user) {
    return apiError("unauthorized", 401);
  }
  return NextResponse.json(user);
}

// PATCH: change own name. Only admins change email (login) and role.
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

  try {
    await prisma.user.update({
      where: { id: session.user.id },
      data: { name: parsed.data.name },
    });
    audit("USER_UPDATED", session.user.id, { userId: session.user.id, fields: ["name"] });
    return NextResponse.json({ name: parsed.data.name });
  } catch (error) {
    logServerError("PATCH /api/me", error);
    return apiError("serverError", 500);
  }
}
