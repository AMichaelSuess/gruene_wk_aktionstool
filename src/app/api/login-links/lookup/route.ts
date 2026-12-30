import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentDb } from "@/lib/chapter-db";
import { latestSignupDetails } from "@/lib/account-link";
import { logServerError } from "@/lib/audit";
import { apiError, rateLimited } from "@/lib/api-response";
import { findLoginToken } from "@/lib/login-link";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { needsConsent } from "@/lib/consent";
import { asMember, findAccount, loginMethodOf } from "@/lib/members";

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
    return rateLimited("POST /api/login-links/lookup");
  }

  try {
    const parsed = tokenSchema.safeParse(await readJsonLimited(req, MAX_BODY_BYTES));
    if (!parsed.success) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 400);
    }

    const db = await currentDb();
    const token = await findLoginToken(db.chapterId, parsed.data.token);
    const account = token && (await findAccount({ email: token.email }));
    const member = asMember(account, db.chapterId);
    const method = member && loginMethodOf(member);
    if (!token || (member && !method)) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 404);
    }

    // Without an account, the link leads to "Konto anlegen"; with one from another chapter,
    // to the question whether to use it here, too (/api/accounts/join)
    return NextResponse.json({
      email: token.email,
      needs: method ?? (account ? ("join" as const) : ("newAccount" as const)),
      needsConsent: !member || needsConsent(member),
      // Fills in "Konto anlegen"
      details: account ? null : await latestSignupDetails(db, token.email),
    });
  } catch (error) {
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidLoginLink", 400);
    logServerError("POST /api/login-links/lookup", error);
    return apiError("serverError", 500);
  }
}
