import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createAnmeldungenExcel, createAnmeldungenTxt } from "@/lib/excel";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import { expertAktionWhere } from "@/lib/aktion-teams";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const exportFormat = searchParams.get("format") || "xlsx";
  const aktionId = searchParams.get("actionId");
  const wahlkreisId = searchParams.get("districtId");
  const teamId = searchParams.get("teamId");

  const where: Prisma.SignupWhereInput = {};

  if (aktionId) {
    where.actionId = aktionId;
  }

  let aktionWhere: Prisma.ActionWhereInput | undefined;
  if (session.user.role === "EXPERT") {
    // Team-Isolation: nur Anmeldungen von Aktionen der eigenen Teams oder
    // selbst erstellter Aktionen
    aktionWhere = expertAktionWhere(session.user);
  } else if (teamId) {
    aktionWhere = { teams: { some: { teamId } } };
  }

  if (wahlkreisId) {
    aktionWhere = { ...aktionWhere, districtId: wahlkreisId };
  }
  if (aktionWhere) {
    where.action = aktionWhere;
  }

  const anmeldungen = await prisma.signup.findMany({
    where,
    include: { action: true },
    orderBy: { createdAt: "desc" },
  });

  audit("EXPORT_ANMELDUNGEN", session.user.id, {
    format: exportFormat,
    aktionId,
    teamId,
    wahlkreisId,
    count: anmeldungen.length,
  });

  const exportData = anmeldungen.map((a) => ({
    vorname: a.firstName,
    nachname: a.lastName,
    email: a.email,
    telefon: a.phone,
    signalName: a.signalName,
    aktionTitel: a.action.title,
    aktionDatum: format(a.action.date, "dd.MM.yyyy", { locale: de }),
    aktionOrt: a.action.address,
    aktionDatumMitTag: format(a.action.date, "dd.MM.yy (EEE)", { locale: de }),
    aktionStartzeit: a.action.startTime,
    aktionEndzeit: a.action.endTime,
    aktionAnsprechpersonName: a.action.contactName,
  }));

  if (exportFormat === "txt") {
    const txt = createAnmeldungenTxt(exportData);
    return new NextResponse(txt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="anmeldungen.txt"`,
      },
    });
  }

  const buffer = await createAnmeldungenExcel(exportData);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="anmeldungen.xlsx"`,
    },
  });
}
