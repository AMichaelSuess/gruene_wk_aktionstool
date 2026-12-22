import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit, logServerError } from "@/lib/audit";
import { createFailureCounter } from "@/lib/rate-limit";
import { passwordChangeSchema } from "@/lib/validators";
import { apiError, validationError } from "@/lib/api-response";

// Begrenzt das Durchprobieren des aktuellen Passworts aus einer offenen Sitzung heraus
const failures = createFailureCounter(5, 15 * 60 * 1000);

// POST: eigenes Passwort aendern; erfordert das aktuelle Passwort
export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return apiError("unauthorized", 401);
  }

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
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.active) {
      return apiError("unauthorized", 401);
    }

    const ok = await bcrypt.compare(parsed.data.currentPassword, user.password);
    if (!ok) {
      failures.recordFailure(userId);
      return apiError("wrongPassword", 400);
    }

    failures.reset(userId);
    const hash = await bcrypt.hash(parsed.data.newPassword, 12);
    // Neue Sitzungsversion: alle bestehenden Sitzungen enden, auch die aktuelle
    // (die Konto-Seite meldet danach ab und schickt zum Login)
    await prisma.user.update({
      where: { id: userId },
      data: { password: hash, sessionVersion: { increment: 1 } },
    });
    audit("PASSWORD_CHANGED", userId, {});

    return NextResponse.json({ message: "Password changed" });
  } catch (error) {
    logServerError("PUT /api/me/password", error);
    return apiError("serverError", 500);
  }
}
