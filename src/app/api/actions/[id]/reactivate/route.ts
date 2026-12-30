import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { sendEmail } from "@/lib/email";
import { audit } from "@/lib/audit";
import { getChapterSettings } from "@/lib/chapter-settings";
import { reactivationEmail } from "@/lib/email-templates";
import { recipientLocales } from "@/lib/recipient-locale";
import { hasActionAccess } from "@/lib/action-teams";
import { hasStarted } from "@/lib/action-time";
import { apiError } from "@/lib/api-response";

// POST: a cancelled action takes place after all. The signups were kept, and
// everyone gets an email with the current details, because they were told that
// it is cancelled and it may have been edited since.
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
  });

  if (!existing) {
    return apiError("actionNotFound", 404);
  }

  if (!hasActionAccess(session.user, existing)) {
    audit("ACCESS_DENIED", session.user.id, { chapterId: db.chapterId, actionId: id, route: "POST /api/actions/[id]/reactivate" });
    return apiError("forbidden", 403);
  }

  if (hasStarted(existing)) {
    return apiError("actionStarted", 409);
  }

  // As when cancelling: only the request that changes the status sends the emails
  const { count } = await db.action.updateMany({
    where: { id, status: "CANCELLED" },
    data: { status: "ACTIVE" },
  });
  if (count === 0) {
    return NextResponse.json({ message: "Action reactivated" });
  }

  audit("ACTION_REACTIVATED", session.user.id, { chapterId: db.chapterId, actionId: id, emails: existing.signups.length });

  const chapter = await getChapterSettings();
  const localeFor = await recipientLocales(chapter, existing.signups.map(({ email }) => email));
  for (const signup of existing.signups) {
    const emailData = reactivationEmail(
      localeFor(signup.email, signup.locale),
      chapter,
      signup.firstName,
      {
        // With calendar links: many will have deleted the entry
        id: existing.id,
        title: existing.title,
        date: existing.date,
        startTime: existing.startTime,
        endTime: existing.endTime,
        address: existing.address,
        contactName: existing.contactName,
        contactEmail: existing.contactEmail,
        contactPhone: existing.contactPhone,
      },
      signup.cancelToken ?? undefined
    );
    await sendEmail({
      chapter,
      to: signup.email,
      ...emailData,
      type: "CHANGE",
      actionId: existing.id,
    });
  }

  return NextResponse.json({ message: "Action reactivated" });
}
