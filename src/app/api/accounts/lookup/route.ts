import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentDb } from "@/lib/chapter-db";
import { findAccountToken, latestSignupDetails } from "@/lib/account-link";
import { apiError, rateLimited } from "@/lib/api-response";
import { logServerError } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";

const tokenSchema = z.object({ token: z.string().min(1).max(128) });

const MAX_BODY_BYTES = 1024;
// Per minute and IP, only links that don't work (see /api/login-links/lookup)
const failures = createFailureCounter(20, 60 * 1000);

// POST: what to fill in on the page behind "Konto anlegen" in a signup
// confirmation. Read-only, because mail scanners open links. As soon as the
// address has an account, the link is worth nothing.
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) {
    return rateLimited("POST /api/accounts/lookup");
  }

  try {
    const parsed = tokenSchema.safeParse(await readJsonLimited(req, MAX_BODY_BYTES));
    if (!parsed.success) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 400);
    }

    const db = await currentDb();
    const token = await findAccountToken(db.chapterId, parsed.data.token);
    const user = token && (await prisma.user.findUnique({ where: { email: token.email }, select: { id: true } }));
    if (!token || user) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 404);
    }

    return NextResponse.json({ email: token.email, details: await latestSignupDetails(db, token.email) });
  } catch (error) {
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidLoginLink", 400);
    logServerError("POST /api/accounts/lookup", error);
    return apiError("serverError", 500);
  }
}
