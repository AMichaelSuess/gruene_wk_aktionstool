import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentDb } from "@/lib/chapter-db";
import { latestSignupDetails } from "@/lib/account-link";
import { logServerError } from "@/lib/audit";
import { apiError } from "@/lib/api-response";
import { findLoginToken } from "@/lib/login-link";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { loginMethod } from "@/lib/roles";

const tokenSchema = z.object({ token: z.string().min(1).max(128) });

// A token is 64 hex characters; anything much larger is not a real request
const MAX_BODY_BYTES = 1024;
// Per minute and IP. Counts only links that don't work, so staff behind one
// shared address never get in each other's way. Not createRateLimiter, for the
// same reason as in ../route.ts.
const failures = createFailureCounter(20, 60 * 1000);

// POST: what the page behind a login link has to ask for. Read-only: mail
// scanners open links, so opening one must not use it up. Only for display,
// the login itself decides again by the role in the database.
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) {
    return apiError("rateLimited", 429);
  }

  try {
    const parsed = tokenSchema.safeParse(await readJsonLimited(req, MAX_BODY_BYTES));
    if (!parsed.success) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 400);
    }

    const token = await findLoginToken(parsed.data.token);
    const user = token
      ? await prisma.user.findUnique({ where: { email: token.email }, select: { role: true, active: true, consentAt: true } })
      : null;
    const method = user?.active ? loginMethod(user) : null;
    if (!token || (user && !method)) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 404);
    }

    // Without an account, the link leads to "Konto anlegen"
    return NextResponse.json({
      email: token.email,
      needs: method ?? ("newAccount" as const),
      needsConsent: !user?.consentAt,
      // Fills in "Konto anlegen"
      details: user ? null : await latestSignupDetails(await currentDb(), token.email),
    });
  } catch (error) {
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidLoginLink", 400);
    logServerError("POST /api/login-links/lookup", error);
    return apiError("serverError", 500);
  }
}
