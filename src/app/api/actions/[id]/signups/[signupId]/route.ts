import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { audit } from "@/lib/audit";
import { hasActionAccess } from "@/lib/action-teams";
import { apiError } from "@/lib/api-response";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; signupId: string }> }
) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const { id, signupId: signupId } = await params;

  const action = await db.action.findUnique({
    where: { id },
    select: { createdById: true, teams: { select: { teamId: true } } },
  });

  if (!action) {
    return apiError("actionNotFound", 404);
  }

  if (!hasActionAccess(session.user, action)) {
    audit("ACCESS_DENIED", session.user.id, { chapterId: db.chapterId, actionId: id, route: "DELETE /api/actions/[id]/signups/[signupId]" });
    return apiError("forbidden", 403);
  }

  // Scope the delete to the action whose access was just checked, so a
  // signup of another action cannot be deleted through this one.
  const result = await db.signup.deleteMany({
    where: { id: signupId, actionId: id },
  });
  if (result.count === 0) {
    return apiError("signupNotFound", 404);
  }
  audit("SIGNUP_DELETED", session.user.id, { chapterId: db.chapterId, signupId, actionId: id });
  return NextResponse.json({ message: "Signup deleted" });
}
