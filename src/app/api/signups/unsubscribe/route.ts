import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-body";
import { logServerError } from "@/lib/audit";
import { apiError, rateLimited } from "@/lib/api-response";
import { currentDb } from "@/lib/chapter-db";
import { unsubscribe } from "@/lib/unsubscribe";

const tokenSchema = z.object({ token: z.string().min(1).max(128) });

// A token is 64 hex characters; anything much larger is not a real request
const MAX_BODY_BYTES = 1024;
const isRateLimited = createRateLimiter(20, 60 * 1000); // per minute and IP

// POST: performs the unsubscribe after the person confirmed it.
export async function POST(req: NextRequest) {
  if (isRateLimited(clientIp(req))) {
    return rateLimited("POST /api/signups/unsubscribe");
  }

  try {
    const parsed = tokenSchema.safeParse(await readJsonLimited(req, MAX_BODY_BYTES));
    if (!parsed.success) {
      return apiError("invalidUnsubscribeLink", 400);
    }
    if (!(await unsubscribe(await currentDb(), { cancelToken: parsed.data.token }))) {
      return apiError("signupNotFound", 404);
    }

    return NextResponse.json({ message: "Unsubscribed" });
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return apiError("bodyTooLarge", 413);
    }
    if (error instanceof SyntaxError) {
      return apiError("invalidUnsubscribeLink", 400);
    }
    logServerError("POST /api/signups/unsubscribe", error);
    return apiError("serverError", 500);
  }
}
