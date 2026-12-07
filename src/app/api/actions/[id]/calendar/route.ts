import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { KALENDER_SELECT, icsDatei, icsDateiname } from "@/lib/kalender";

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
  const aktion = await prisma.aktion.findUnique({ where: { id }, select: KALENDER_SELECT });
  if (!aktion) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  return new NextResponse(icsDatei(aktion), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${icsDateiname(aktion)}"`,
      // The action can change; always fetch the current state
      "Cache-Control": "no-store",
    },
  });
}
