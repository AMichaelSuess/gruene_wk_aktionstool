import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { sendEmail } from "@/lib/email";
import { audit } from "@/lib/audit";
import { getChapterSettings } from "@/lib/chapter-settings";
import { cancellationEmail } from "@/lib/email-templates";
import { recipientLocales } from "@/lib/recipient-locale";
import { hasActionAccess } from "@/lib/action-teams";
import { apiError } from "@/lib/api-response";

// POST: cancel an action. It is kept (status CANCELLED), everyone signed up
// gets a cancellation email. Permanent deletion without emails:
// DELETE /api/actions/[id] (admins only).
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const { id } = await params;

  const existing = await db.action.findUnique({
    where: { id },
    include: { signups: true, teams: { select: { teamId: true } } },
    // createdById is a scalar field – included automatically
  });

  if (!existing) {
    return apiError("actionNotFound", 404);
  }

  if (!hasActionAccess(session.user, existing)) {
    audit("ACCESS_DENIED", session.user.id, { chapterId: db.chapterId, actionId: id, route: "POST /api/actions/[id]/cancel" });
    return apiError("forbidden", 403);
  }

  // The database decides who cancels: a second click, an old tab or another
  // expert at the same moment must not send the emails again
  const { count } = await db.action.updateMany({
    where: { id, status: { not: "CANCELLED" } },
    data: { status: "CANCELLED" },
  });
  if (count === 0) {
    return NextResponse.json({ message: "Action cancelled" });
  }

  audit("ACTION_CANCELLED", session.user.id, { chapterId: db.chapterId, actionId: id, emails: existing.signups.length });

  // Send cancellation email to all registrants
  const chapter = await getChapterSettings();
  const localeFor = await recipientLocales(chapter, existing.signups.map(({ email }) => email));
  for (const signup of existing.signups) {
    const emailData = cancellationEmail(localeFor(signup.email, signup.locale), chapter, signup.firstName, {
      title: existing.title,
      date: existing.date,
      startTime: existing.startTime,
      endTime: existing.endTime,
      address: existing.address,
      contactName: existing.contactName,
      contactEmail: existing.contactEmail,
      contactPhone: existing.contactPhone,
    });
    await sendEmail({
      chapter,
      to: signup.email,
      ...emailData,
      type: "CANCELLATION",
      actionId: existing.id,
    });
  }

  return NextResponse.json({ message: "Action cancelled" });
}
