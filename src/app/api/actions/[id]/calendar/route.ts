import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { CALENDAR_SELECT, icsFile, icsFileName } from "@/lib/kalender";

// Public like GET /api/actions/[id] (SEC-05)
const isRateLimited = createRateLimiter(30, 60 * 1000); // per minute

/** Calendar file (.ics) of one action, offered after signing up. */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (isRateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "Zu viele Anfragen. Bitte versuche es später erneut." },
      { status: 429 }
    );
  }

  const { id } = await params;
  const action = await prisma.action.findUnique({ where: { id }, select: CALENDAR_SELECT });
  if (!action) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  return new NextResponse(icsFile(action), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${icsFileName(action)}"`,
      // The action can change; always fetch the current state
      "Cache-Control": "no-store",
    },
  });
}
