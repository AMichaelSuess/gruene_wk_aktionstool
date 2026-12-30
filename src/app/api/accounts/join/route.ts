import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { apiError, rateLimited, validationError } from "@/lib/api-response";
import { audit, logServerError } from "@/lib/audit";
import { currentChapterId } from "@/lib/chapter-db";
import { findLoginToken } from "@/lib/login-link";
import { findAccount, joinChapter } from "@/lib/members";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { joinSchema } from "@/lib/validators";

const MAX_BODY_BYTES = 1024;
// Per minute and IP, only links that don't work (see /api/login-links/lookup)
const failures = createFailureCounter(20, 60 * 1000);

/**
 * POST: someone with an account from another chapter uses it here, too, as a volunteer.
 * Only with a login link of this chapter, not with the one from the confirmation of a
 * signup: that one works for a day and never opens an account that exists.
 *
 * The page logs in right afterwards with the same link, through the same checks as every
 * other login: it is not used up here.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) {
    return rateLimited("POST /api/accounts/join");
  }

  try {
    const { token, consent } = joinSchema.parse(await readJsonLimited(req, MAX_BODY_BYTES));
    const chapterId = await currentChapterId();
    const found = await findLoginToken(chapterId, token);
    const account = found && (await findAccount({ email: found.email }));
    if (!account || !(await joinChapter(chapterId, account, consent))) {
      failures.recordFailure(ip);
      return apiError("invalidLoginLink", 404);
    }
    audit("MEMBERSHIP_CREATED", account.id, { chapterId, ip });
    audit("CONSENT_GIVEN", account.id, { chapterId, version: consent });
    return NextResponse.json({ message: "Joined" }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("POST /api/accounts/join", error);
    return apiError("serverError", 500);
  }
}
