import { NextRequest, NextResponse } from "next/server";
import { audit, logServerError } from "@/lib/audit";
import { apiError } from "@/lib/api-response";
import { isPending } from "@/lib/admin-user";
import { currentChapterId } from "@/lib/chapter-db";
import { findMember } from "@/lib/members";
import { sendInvitation, sendPasswordLink } from "@/lib/password-link";
import { mayManageAccount, requireAdmin } from "@/lib/require-role";
import { isStaff } from "@/lib/roles";

// POST: emails the person a link to choose a password (invitation or reset)
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;

  try {
    const { id } = await params;
    // The own password needs the current one (/api/me/password), not just an open session
    if (id === session.user.id) return apiError("cannotResetOwnPassword", 400);

    const chapterId = await currentChapterId();
    const user = await findMember(chapterId, { id });
    if (!user) return apiError("userNotFound", 404);
    if (!(await mayManageAccount(session, user))) {
      audit("ACCESS_DENIED", session.user.id, { userId: id, route: "POST /api/users/[id]/password-link" });
      return apiError("platformAdminProtected", 403);
    }
    if (!isStaff(user)) return apiError("noPasswordLogin", 400);
    if (!user.active) return apiError("userInactive", 400);

    // Not a reset: whoever has not been here yet gets the invitation again
    const pending = user.memberships.some((membership) => membership.chapterId === chapterId && isPending(membership));
    return NextResponse.json({ sent: await (pending ? sendInvitation : sendPasswordLink)(user, session.user.id) });
  } catch (error) {
    logServerError("POST /api/users/[id]/password-link", error);
    return apiError("serverError", 500);
  }
}
