import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { hasStarted } from "@/lib/action-time";
import { apiError, validationError } from "@/lib/api-response";
import { logServerError } from "@/lib/audit";
import { currentDb } from "@/lib/chapter-db";
import { ownEmail, signupsOf } from "@/lib/my-signups";
import { requireUser } from "@/lib/require-role";
import { unsubscribe } from "@/lib/unsubscribe";
import { mySignupSchema } from "@/lib/validators";

type Context = { params: Promise<{ signupId: string }> };

/**
 * PATCH: change name and contact details of an own signup, with `applyToAll`
 * also of all others that are still to come. Not once the action has started.
 * Someone else's signup is answered like one that doesn't exist.
 */
export async function PATCH(req: NextRequest, { params }: Context) {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  try {
    const { signupId } = await params;
    const { applyToAll, ...input } = mySignupSchema.parse(await req.json());

    const email = await ownEmail(db, session.user.id);
    if (!email) return apiError("unauthorized", 401);

    const signup = await db.signup.findUnique({
      where: { id: signupId, email },
      select: { action: { select: { date: true, startTime: true } } },
    });
    if (!signup) return apiError("signupNotFound", 404);
    if (hasStarted(signup.action)) return apiError("signupLocked", 409);

    const ids = applyToAll
      ? (await signupsOf(db, email)).filter((s) => !s.started).map((s) => s.id)
      : [signupId];
    const { count } = await db.signup.updateMany({
      // The address again, in case anything changed in the meantime
      where: { id: { in: ids }, email },
      data: { ...input, phone: input.phone || null, signalName: input.signalName || null },
    });
    if (count === 0) return apiError("signupNotFound", 404);
    return NextResponse.json({ updated: count });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("PATCH /api/me/signups/[signupId]", error);
    return apiError("serverError", 500);
  }
}

// DELETE: unsubscribe, with the same effect as the link in the emails
export async function DELETE(_req: NextRequest, { params }: Context) {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  try {
    const { signupId } = await params;
    const db = await currentDb();
    const email = await ownEmail(db, session.user.id);
    if (!email) return apiError("unauthorized", 401);
    if (!(await unsubscribe(db, { id: signupId, email }))) return apiError("signupNotFound", 404);
    return NextResponse.json({ message: "Unsubscribed" });
  } catch (error) {
    logServerError("DELETE /api/me/signups/[signupId]", error);
    return apiError("serverError", 500);
  }
}
