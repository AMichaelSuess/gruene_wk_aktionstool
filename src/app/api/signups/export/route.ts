import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createSignupsExcel, createSignupsTxt } from "@/lib/excel";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { expertActionWhere } from "@/lib/action-teams";
import { apiError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return apiError("unauthorized", 401);
  }

  const { searchParams } = new URL(req.url);
  const exportFormat = searchParams.get("format") || "xlsx";
  const actionId = searchParams.get("actionId");
  const districtId = searchParams.get("districtId");
  const teamId = searchParams.get("teamId");

  const where: Prisma.SignupWhereInput = {};

  if (actionId) {
    where.actionId = actionId;
  }

  let actionWhere: Prisma.ActionWhereInput | undefined;
  if (session.user.role === "EXPERT") {
    // Team-Isolation: nur Anmeldungen von Aktionen der eigenen Teams oder
    // selbst erstellter Aktionen
    actionWhere = expertActionWhere(session.user);
  } else if (teamId) {
    actionWhere = { teams: { some: { teamId } } };
  }

  if (districtId) {
    actionWhere = { ...actionWhere, districtId: districtId };
  }
  if (actionWhere) {
    where.action = actionWhere;
  }

  const signups = await prisma.signup.findMany({
    where,
    include: { action: true },
    orderBy: { createdAt: "desc" },
  });

  audit("EXPORT_SIGNUPS", session.user.id, {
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
    actionTitle: a.action.title,
    actionDate: format(a.action.date, "dd.MM.yyyy", { locale: de }),
    actionLocation: a.action.address,
    actionDateWithWeekday: format(a.action.date, "dd.MM.yy (EEE)", { locale: de }),
    actionStartTime: a.action.startTime,
    actionEndTime: a.action.endTime,
    actionContactName: a.action.contactName,
  }));

  if (exportFormat === "txt") {
    const txt = createSignupsTxt(exportData);
    return new NextResponse(txt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="anmeldungen.txt"`,
      },
    });
  }

  const buffer = await createSignupsExcel(exportData);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="anmeldungen.xlsx"`,
    },
  });
}
