import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireStaff } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { audit } from "@/lib/audit";
import { createSignupsExcel, createSignupsTxt } from "@/lib/excel";
import { translator } from "@/i18n/messages";
import { downloadLocale } from "@/lib/download-locale";
import { manageableActionWhere } from "@/lib/action-teams";
import { isAdmin } from "@/lib/roles";

export async function GET(req: NextRequest) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const { searchParams } = new URL(req.url);
  const exportFormat = searchParams.get("format") || "xlsx";
  const actionId = searchParams.get("actionId");
  const districtId = searchParams.get("districtId");
  const teamId = searchParams.get("teamId");

  const where: Prisma.SignupWhereInput = {};

  if (actionId) {
    where.actionId = actionId;
  }

  // Team isolation: experts get only signups of actions of their own teams or
  // of self-created actions
  const actionWhere = manageableActionWhere(session.user);
  if (teamId && isAdmin(session.user)) {
    actionWhere.teams = { some: { teamId } };
  }
  if (districtId) {
    actionWhere.districtId = districtId;
  }
  where.action = actionWhere;

  const signups = await db.signup.findMany({
    where,
    include: { action: true },
    orderBy: { createdAt: "desc" },
  });

  audit("EXPORT_SIGNUPS", session.user.id, {
chapterId: db.chapterId,
    format: exportFormat,
    actionId,
    teamId,
    districtId,
    count: signups.length,
  });

  const exportData = signups.map((a) => ({
    firstName: a.firstName,
    lastName: a.lastName,
    email: a.email,
    phone: a.phone,
    signalName: a.signalName,
    action: {
      title: a.action.title,
      date: a.action.date,
      startTime: a.action.startTime,
      endTime: a.action.endTime,
      address: a.action.address,
      contactName: a.action.contactName,
    },
  }));
  const locale = downloadLocale(req.url);
  const fileName = translator(locale)("excel.files.signups");

  if (exportFormat === "txt") {
    const txt = createSignupsTxt(locale, exportData);
    return new NextResponse(txt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}.txt"`,
      },
    });
  }

  const buffer = await createSignupsExcel(locale, exportData);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}.xlsx"`,
    },
  });
}
