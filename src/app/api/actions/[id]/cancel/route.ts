import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { audit } from "@/lib/audit";
import { cancellationEmail } from "@/lib/email-templates";
import { hasActionAccess } from "@/lib/aktion-teams";

// POST: Aktion absagen. Sie bleibt erhalten (Status CANCELLED), alle
// Angemeldeten bekommen eine Absage-Mail. Endgueltiges Loeschen ohne Mails:
// DELETE /api/actions/[id] (nur Admins).
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const { id } = await params;

  const existing = await prisma.action.findUnique({
    where: { id },
    include: { signups: true, teams: { select: { teamId: true } } },
    // createdById is a scalar field – included automatically
  });

  if (!existing) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  if (!hasActionAccess(session.user, existing)) {
    audit("ACCESS_DENIED", session.user.id, { actionId: id, route: "POST /api/actions/[id]/cancel" });
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  await prisma.action.update({
    where: { id },
    data: { status: "CANCELLED" },
  });

  // Send cancellation email to all registrants
  if (existing.signups.length > 0) {
    const emailData = cancellationEmail({
      title: existing.title,
      date: existing.date,
      startTime: existing.startTime,
      endTime: existing.endTime,
      address: existing.address,
      contactName: existing.contactName,
      contactEmail: existing.contactEmail,
      contactPhone: existing.contactPhone,
    });

    for (const signup of existing.signups) {
      await sendEmail({
        to: signup.email,
        subject: emailData.subject,
        html: emailData.html,
        type: "CANCELLATION",
        actionId: existing.id,
      });
    }
  }

  return NextResponse.json({ message: "Aktion abgesagt" });
}
