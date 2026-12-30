import { NextRequest, NextResponse } from "next/server";
import { currentDb } from "@/lib/chapter-db";
import { getChapterSettings } from "@/lib/chapter-settings";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { CALENDAR_SELECT, icsFile, icsFileName } from "@/lib/calendar";
import { downloadLocale } from "@/lib/download-locale";
import { apiError, rateLimited } from "@/lib/api-response";

// Public like GET /api/actions/[id] (SEC-05)
const isRateLimited = createRateLimiter(30, 60 * 1000); // per minute

/** Calendar file (.ics) of one action, offered after signing up. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (isRateLimited(clientIp(req))) {
    return rateLimited("GET /api/actions/[id]/calendar");
  }
  const db = await currentDb();

  const { id } = await params;
  const action = await db.action.findUnique({ where: { id }, select: CALENDAR_SELECT });
  if (!action) {
    return apiError("actionNotFound", 404);
  }

  const locale = downloadLocale(req.url);
  return new NextResponse(icsFile(await getChapterSettings(), locale, action), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${icsFileName(locale, action)}"`,
      // The action can change; always fetch the current state
      "Cache-Control": "no-store",
    },
  });
}
