import { after, NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireUser } from "@/lib/require-role";
import { currentChapterId } from "@/lib/chapter-db";
import { prisma } from "@/lib/db";
import { findMember } from "@/lib/members";
import { audit, logServerError } from "@/lib/audit";
import { isStaff } from "@/lib/roles";
import { sendPasswordChangedNotice } from "@/lib/password-link";
import { createFailureCounter } from "@/lib/rate-limit";
import { passwordChangeSchema } from "@/lib/validators";
import { apiError, validationError } from "@/lib/api-response";

// Limits guessing the current password from an open session
const failures = createFailureCounter(5, 15 * 60 * 1000);

// PUT: change own password; requires the current password
export async function PUT(req: NextRequest) {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  const userId = session.user.id;
  if (failures.isBlocked(userId)) {
    return apiError("passwordRateLimited", 429);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("invalidRequest", 400);
  }

  const parsed = passwordChangeSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(parsed.error);
  }

  try {
    const user = await findMember(await currentChapterId(), { id: userId });
    if (!user?.active) {
      return apiError("unauthorized", 401);
    }

    // Volunteers have none, and a password must never appear on their account
    if (!isStaff(user) || !user.password) return apiError("noPasswordLogin", 400);

    const ok = await bcrypt.compare(parsed.data.currentPassword, user.password);
    if (!ok) {
      failures.recordFailure(userId);
      // Perhaps not the person, but somebody at a browser that is still logged in
      audit("PASSWORD_CHECK_FAILED", userId, { chapterId: null, locked: failures.isBlocked(userId) });
      return apiError("wrongPassword", 400);
    }

    failures.reset(userId);
    const hash = await bcrypt.hash(parsed.data.newPassword, 12);
    // New session version: all existing sessions and trusted browsers end, including the current one
    // (the account page then logs out and sends the user to the login)
    // Fails if an admin changed the account while the password was being checked,
    // so a password can't end up on an account that just became a volunteer's.
    await prisma.user.update({
      where: { id: userId, sessionVersion: user.sessionVersion },
      data: { password: hash, sessionVersion: { increment: 1 }, mustChangePassword: false },
    });
    audit("PASSWORD_CHANGED", userId, { chapterId: null });
    after(() => sendPasswordChangedNotice(user));

    return NextResponse.json({ message: "Password changed" });
  } catch (error) {
    logServerError("PUT /api/me/password", error);
    return apiError("serverError", 500);
  }
}
