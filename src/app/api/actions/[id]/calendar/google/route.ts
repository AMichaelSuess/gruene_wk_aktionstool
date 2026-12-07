import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { KALENDER_SELECT, googleKalenderUrl } from "@/lib/kalender";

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

  const res = NextResponse.redirect(googleKalenderUrl(aktion), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
