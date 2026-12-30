import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logServerError } from "@/lib/audit";
import { apiError, rateLimited } from "@/lib/api-response";
import { currentChapterId } from "@/lib/chapter-db";
import { needsConsent } from "@/lib/consent";
import { findPasswordToken } from "@/lib/password-link";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";

const tokenSchema = z.object({ token: z.string().min(1).max(128) });
const MAX_BODY_BYTES = 1024;
// Per minute and IP, only links that don't work (see /api/login-links/lookup)
const failures = createFailureCounter(20, 60 * 1000);

// POST: whose password a link sets. Read-only: mail scanners open links.
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) {
    return rateLimited("POST /api/password-links/lookup");
  }

  try {
    const parsed = tokenSchema.safeParse(await readJsonLimited(req, MAX_BODY_BYTES));
    const user = parsed.success ? await findPasswordToken(await currentChapterId(), parsed.data.token) : null;
    if (!user) {
      failures.recordFailure(ip);
      return apiError("invalidPasswordLink", 404);
    }
    return NextResponse.json({ email: user.email, needsConsent: needsConsent(user) });
  } catch (error) {
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("POST /api/password-links/lookup", error);
    return apiError("serverError", 500);
  }
}
