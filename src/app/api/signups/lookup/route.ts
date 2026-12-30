import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentDb } from "@/lib/chapter-db";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { logServerError } from "@/lib/audit";
import { apiError, rateLimited } from "@/lib/api-response";

const tokenSchema = z.object({ token: z.string().min(1).max(128) });

// A token is 64 hex characters; anything much larger is not a real request
const MAX_BODY_BYTES = 1024;
const isRateLimited = createRateLimiter(20, 60 * 1000); // per minute and IP

// POST: which action an unsubscribe link belongs to, so the confirmation page
// can name it. Read-only; returns no personal data. POST keeps the token out
// of URLs and server logs.
export async function POST(req: NextRequest) {
  if (isRateLimited(clientIp(req))) {
    return rateLimited("POST /api/signups/lookup");
  }

  try {
    const parsed = tokenSchema.safeParse(await readJsonLimited(req, MAX_BODY_BYTES));
    if (!parsed.success) {
      return apiError("invalidUnsubscribeLink", 400);
    }

    const db = await currentDb();
    const signup = await db.signup.findUnique({
      where: { cancelToken: parsed.data.token },
      select: { action: { select: { title: true, date: true, startTime: true } } },
    });

    if (!signup) {
      return apiError("signupNotFound", 404);
    }

    return NextResponse.json(signup.action);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return apiError("bodyTooLarge", 413);
    }
    if (error instanceof SyntaxError) {
      return apiError("invalidUnsubscribeLink", 400);
    }
    logServerError("POST /api/signups/lookup", error);
    return apiError("serverError", 500);
  }
}
