import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { initialen } from "@/lib/initialen";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { ZodError } from "zod";
import { aktionUpdateSchema } from "@/lib/validators";
import { geocodeAddress } from "@/lib/geocoding";
import { sendEmail } from "@/lib/email";
import { audit, logServerError } from "@/lib/audit";
import { aenderungsEmail } from "@/lib/email-templates";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import {
  TEAMS_INCLUDE,
  EIGENES_TEAM_BEHALTEN_FEHLER,
  FREMDES_TEAM_ENTFERNEN_FEHLER,
  UNBEKANNTES_TEAM_FEHLER,
  flattenTeams,
  hasAktionAccess,
  keepsOwnTeam,
  removesForeignTeam,
  normalizeTeamIds,
  teamsExist,
} from "@/lib/aktion-teams";

// Rate limiting for public GET endpoint (SEC-05)
const isRateLimited = createRateLimiter(30, 60 * 1000); // per minute, detail endpoint

const DETAIL_INCLUDE = {
  wahlkreis: true,
  teams: TEAMS_INCLUDE,
  _count: { select: { anmeldungen: true } },
} satisfies Prisma.AktionInclude;

type DetailAktion = ReturnType<typeof flattenTeams<Prisma.AktionGetPayload<{ include: typeof DETAIL_INCLUDE }>>>;

function publicView({ ansprechpersonEmail: _e, ansprechpersonTelefon: _t, createdById: _c, ...publicAktion }: DetailAktion) {
  return { ...publicAktion, ansprechpersonName: initialen(publicAktion.ansprechpersonName) };
}

// Declared, because TypeScript would drop the full action from an inferred
// return type: it has every field of the public one (see src/lib/api.ts)
type GetResponse = NextResponse<DetailAktion | ReturnType<typeof publicView> | { error: string }>;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<GetResponse> {
  if (isRateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "Zu viele Anfragen. Bitte versuche es spaeter erneut." },
      { status: 429 }
    );
  }

  const { id } = await params;

  const found = await prisma.aktion.findUnique({
    where: { id },
    include: DETAIL_INCLUDE,
  });

  if (!found) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }
  const aktion = flattenTeams(found);

  // Contact details only for people who may work on this action; everyone
  // else (anonymous visitors, experts of other teams) gets the public view
  const session = await auth();
  const darfBearbeiten =
    !!session &&
    hasAktionAccess(session.user, {
      createdById: aktion.createdById,
      teams: aktion.teams.map((t) => ({ teamId: t.id })),
    });
  if (!darfBearbeiten) {
    return NextResponse.json(publicView(aktion));
  }

  return NextResponse.json(aktion);
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const { id } = await params;

  const existing = await prisma.aktion.findUnique({
    where: { id },
    include: { anmeldungen: true, teams: { select: { teamId: true } } },
  });

  if (!existing) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  // Experts: nur Aktionen eines ihrer Teams oder selbst angelegte
  if (!hasAktionAccess(session.user, existing)) {
    audit("ZUGRIFF_VERWEIGERT", session.user.id, { aktionId: id, route: "PUT /api/actions/[id]" });
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  try {
    const body: unknown = await req.json();
    // Gespeichert als Mitternacht UTC des Kalendertags
    const bisherigesDatum = existing.datum.toISOString().slice(0, 10);
    const validated = aktionUpdateSchema(bisherigesDatum).parse(body);

    let latitude = validated.latitude;
    let longitude = validated.longitude;
    // Neue Adresse, oder noch kein Kartenpunkt (z. B. aus einem grossen Import)
    const ohnePunkt = existing.latitude == null || existing.longitude == null;
    if ((validated.adresse !== existing.adresse || ohnePunkt) && (!latitude || !longitude)) {
      const geo = await geocodeAddress(validated.adresse);
      if (geo) {
        latitude = geo.latitude;
        longitude = geo.longitude;
      }
    }

    // Track changes for notification
    const changes: { field: string; oldValue: string; newValue: string }[] = [];
    if (validated.datum !== bisherigesDatum) {
      changes.push({
        field: "Datum",
        oldValue: format(existing.datum, "d. MMMM yyyy", { locale: de }),
        newValue: format(new Date(validated.datum), "d. MMMM yyyy", { locale: de }),
      });
    }
    if (validated.startzeit !== existing.startzeit) {
      changes.push({ field: "Startzeit", oldValue: existing.startzeit, newValue: validated.startzeit });
    }
    if (validated.endzeit !== existing.endzeit) {
      changes.push({ field: "Endzeit", oldValue: existing.endzeit, newValue: validated.endzeit });
    }
    if (validated.adresse !== existing.adresse) {
      changes.push({ field: "Adresse", oldValue: existing.adresse, newValue: validated.adresse });
    }

    // Team-Zuordnung ersetzen, falls mitgeschickt (leere Liste = kein Team)
    const newTeamIds =
      validated.teamIds !== undefined ? normalizeTeamIds(validated.teamIds) : undefined;
    if (newTeamIds !== undefined) {
      if (!keepsOwnTeam(session.user, existing, newTeamIds)) {
        return NextResponse.json({ error: EIGENES_TEAM_BEHALTEN_FEHLER }, { status: 400 });
      }
      if (removesForeignTeam(session.user, existing, newTeamIds)) {
        audit("ZUGRIFF_VERWEIGERT", session.user.id, { aktionId: id, route: "PUT /api/actions/[id] (Team entfernen)" });
        return NextResponse.json({ error: FREMDES_TEAM_ENTFERNEN_FEHLER }, { status: 403 });
      }
      if (!(await teamsExist(newTeamIds))) {
        return NextResponse.json({ error: UNBEKANNTES_TEAM_FEHLER }, { status: 400 });
      }
    }

    const aktion = await prisma.aktion.update({
      where: { id },
      data: {
        titel: validated.titel,
        // Wie die Kategorie bewusst nicht in `changes`: eine korrigierte
        // Beschreibung soll keine Aenderungs-Mails an alle Angemeldeten
        // ausloesen. Fehlt das Feld, bleibt sie unveraendert (undefined).
        beschreibung: validated.beschreibung,
        datum: new Date(validated.datum),
        startzeit: validated.startzeit,
        endzeit: validated.endzeit,
        adresse: validated.adresse,
        latitude,
        longitude,
        wahlkreisId: validated.wahlkreisId,
        // Bewusst nicht in `changes`: eine Kategorie-Korrektur ist eine reine
        // Verwaltungsangabe und darf weder Aenderungs-Mails ausloesen noch den
        // Status auf GEAENDERT setzen.
        kategorie: validated.kategorie,
        ansprechpersonName: validated.ansprechpersonName,
        ansprechpersonEmail: validated.ansprechpersonEmail,
        ansprechpersonTelefon: validated.ansprechpersonTelefon,
        maxTeilnehmer: validated.maxTeilnehmer || null,
        status: changes.length > 0 ? "GEAENDERT" : existing.status,
        ...(newTeamIds !== undefined
          ? {
              teams: {
                deleteMany: {},
                create: newTeamIds.map((teamId) => ({ teamId })),
              },
            }
          : {}),
      },
      include: { wahlkreis: true },
    });

    // Diese Adresse bekommt taeglich die Kontaktdaten aller Angemeldeten.
    // Eine Aenderung ist damit ein Weg, auf dem Daten die App verlassen:
    // protokollieren (nur die Aktion, nie die Adresse).
    if (validated.ansprechpersonEmail !== existing.ansprechpersonEmail) {
      audit("ANSPRECHPERSON_GEAENDERT", session.user.id, { aktionId: id });
    }

    // Send change notification to all registrants
    if (changes.length > 0 && existing.anmeldungen.length > 0) {
      for (const anmeldung of existing.anmeldungen) {
        const emailData = aenderungsEmail(
          {
            titel: aktion.titel,
            datum: aktion.datum,
            startzeit: aktion.startzeit,
            endzeit: aktion.endzeit,
            adresse: aktion.adresse,
            ansprechpersonName: aktion.ansprechpersonName,
            ansprechpersonEmail: aktion.ansprechpersonEmail,
            ansprechpersonTelefon: aktion.ansprechpersonTelefon,
          },
          changes,
          anmeldung.cancelToken ?? undefined
        );
        await sendEmail({
          to: anmeldung.email,
          subject: emailData.subject,
          html: emailData.html,
          typ: "AENDERUNG",
          aktionId: aktion.id,
        });
      }
    }

    return NextResponse.json(aktion);
  } catch (error) {
    if (error instanceof ZodError) {
      const firstMessage = error.issues[0]?.message ?? "Validierungsfehler";
      return NextResponse.json({ error: firstMessage, details: error }, { status: 400 });
    }
    logServerError("PUT /api/actions/[id]", error);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}

// DELETE: Aktion endgueltig loeschen (nur Admins, keine E-Mails). Absagen mit
// Benachrichtigung der Angemeldeten: POST /api/actions/[id]/cancel.
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  if (session.user.role !== "ADMIN") {
    audit("ZUGRIFF_VERWEIGERT", session.user.id, { route: "DELETE /api/actions/[id]" });
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  const { id } = await params;

  const existing = await prisma.aktion.findUnique({
    where: { id },
  });

  if (!existing) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  await prisma.aktion.delete({ where: { id } });
  audit("AKTION_ENDGUELTIG_GELOESCHT", session.user.id, { aktionId: id });

  return NextResponse.json({ message: "Aktion gelöscht" });
}
