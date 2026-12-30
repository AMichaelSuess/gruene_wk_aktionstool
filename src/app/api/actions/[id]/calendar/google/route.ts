import { NextRequest, NextResponse } from "next/server";
import { currentDb } from "@/lib/chapter-db";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { CALENDAR_SELECT, googleCalendarUrl } from "@/lib/calendar";
import { downloadLocale } from "@/lib/download-locale";
import { apiError, rateLimited } from "@/lib/api-response";

const isRateLimited = createRateLimiter(30, 60 * 1000); // per minute

/**
 * Redirects to Google Calendar with the action filled in.
 *
 * The page links here instead of to Google directly: an href built from
 * action data in the browser would be an XSS sink (CSP decision D-04 in
 * CLAUDE.md). Here the target origin is fixed on the server.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (isRateLimited(clientIp(req))) {
    return rateLimited("GET /api/actions/[id]/calendar/google");
  }
  const db = await currentDb();

  const { id } = await params;
  const action = await db.action.findUnique({ where: { id }, select: CALENDAR_SELECT });
  if (!action) {
    return apiError("actionNotFound", 404);
  }

  const res = NextResponse.redirect(googleCalendarUrl(downloadLocale(req.url), action), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
