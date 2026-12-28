import { NextRequest, NextResponse } from "next/server";
import { audit, logServerError } from "@/lib/audit";
import { apiError } from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { sendPasswordLink } from "@/lib/password-link";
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

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return apiError("userNotFound", 404);
    if (!(await mayManageAccount(session, user))) {
      audit("ACCESS_DENIED", session.user.id, { userId: id, route: "POST /api/users/[id]/password-link" });
      return apiError("platformAdminProtected", 403);
    }
    if (!isStaff(user)) return apiError("noPasswordLogin", 400);
    if (!user.active) return apiError("userInactive", 400);

    return NextResponse.json({ sent: await sendPasswordLink(user, session.user.id) });
  } catch (error) {
    logServerError("POST /api/users/[id]/password-link", error);
    return apiError("serverError", 500);
  }
}
