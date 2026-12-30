import { NextRequest, NextResponse } from "next/server";
import { keepAccount } from "@/lib/account-cleanup";
import { apiError, rateLimited } from "@/lib/api-response";
import { audit, logServerError } from "@/lib/audit";
import { clientIp, createFailureCounter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { keepAccountSchema } from "@/lib/validators";

const MAX_BODY_BYTES = 1024;
// Per minute and IP, only links that don't work
const failures = createFailureCounter(20, 60 * 1000);

/**
 * POST: "Konto behalten", from the notice that an inactive account will be
 * deleted. Works without a login, so it only keeps the account and says
 * nothing about it. There is no lookup: opening the page asks nothing.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  if (failures.isBlocked(ip)) return rateLimited("POST /api/accounts/keep");

  try {
    const parsed = keepAccountSchema.safeParse(await readJsonLimited(req, MAX_BODY_BYTES));
    const userId = parsed.success ? await keepAccount(parsed.data.token) : null;
    if (!userId) {
      failures.recordFailure(ip);
      return apiError("invalidKeepLink", 404);
    }
    audit("ACCOUNT_KEPT", userId, { chapterId: null, userId });
    return NextResponse.json({ message: "Account kept" });
  } catch (error) {
    if (error instanceof BodyTooLargeError) return apiError("bodyTooLarge", 413);
    if (error instanceof SyntaxError) return apiError("invalidRequest", 400);
    logServerError("POST /api/accounts/keep", error);
    return apiError("serverError", 500);
  }
}
