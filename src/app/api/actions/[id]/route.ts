import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { initials } from "@/lib/initialen";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { ZodError } from "zod";
import { actionUpdateSchema } from "@/lib/validators";
import { geocodeAddress } from "@/lib/geocoding";
import { sendEmail } from "@/lib/email";
import { audit, logServerError } from "@/lib/audit";
import { changeEmail } from "@/lib/email-templates";
import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import {
  TEAMS_INCLUDE,
  KEEP_OWN_TEAM_ERROR,
  REMOVE_FOREIGN_TEAM_ERROR,
  UNKNOWN_TEAM_ERROR,
  flattenTeams,
  hasActionAccess,
  keepsOwnTeam,
  removesForeignTeam,
  normalizeTeamIds,
  teamsExist,
} from "@/lib/aktion-teams";

// Rate limiting for public GET endpoint (SEC-05)
const isRateLimited = createRateLimiter(30, 60 * 1000); // per minute, detail endpoint

const DETAIL_INCLUDE = {
  district: true,
  teams: TEAMS_INCLUDE,
  _count: { select: { signups: true } },
} satisfies Prisma.ActionInclude;

type DetailAction = ReturnType<typeof flattenTeams<Prisma.ActionGetPayload<{ include: typeof DETAIL_INCLUDE }>>>;

function publicView({ contactEmail: _e, contactPhone: _t, createdById: _c, ...publicAction }: DetailAction) {
  return { ...publicAction, contactName: initials(publicAction.contactName) };
}

// Declared, because TypeScript would drop the full action from an inferred
// return type: it has every field of the public one (see src/lib/api.ts)
type GetResponse = NextResponse<DetailAction | ReturnType<typeof publicView> | { error: string }>;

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

  const found = await prisma.action.findUnique({
    where: { id },
    include: DETAIL_INCLUDE,
  });

  if (!found) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }
  const action = flattenTeams(found);

  // Contact details only for people who may work on this action; everyone
  // else (anonymous visitors, experts of other teams) gets the public view
  const session = await auth();
  const canEdit =
    !!session &&
    hasActionAccess(session.user, {
      createdById: action.createdById,
      teams: action.teams.map((t) => ({ teamId: t.id })),
    });
  if (!canEdit) {
    return NextResponse.json(publicView(action));
  }

  return NextResponse.json(action);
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

  const existing = await prisma.action.findUnique({
    where: { id },
    include: { signups: true, teams: { select: { teamId: true } } },
  });

  if (!existing) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  // Experts: nur Aktionen eines ihrer Teams oder selbst angelegte
  if (!hasActionAccess(session.user, existing)) {
    audit("ACCESS_DENIED", session.user.id, { actionId: id, route: "PUT /api/actions/[id]" });
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  try {
    const body: unknown = await req.json();
    // Gespeichert als Mitternacht UTC des Kalendertags
    const previousDate = existing.date.toISOString().slice(0, 10);
    const validated = actionUpdateSchema(previousDate).parse(body);

    let latitude = validated.latitude;
    let longitude = validated.longitude;
    // Neue Adresse, oder noch kein Kartenpunkt (z. B. aus einem grossen Import)
    const withoutCoordinates = existing.latitude == null || existing.longitude == null;
    if ((validated.address !== existing.address || withoutCoordinates) && (!latitude || !longitude)) {
      const geo = await geocodeAddress(validated.address);
      if (geo) {
        latitude = geo.latitude;
        longitude = geo.longitude;
      }
    }

    // Track changes for notification
    const changes: { field: string; oldValue: string; newValue: string }[] = [];
    if (validated.date !== previousDate) {
      changes.push({
        field: "Datum",
        oldValue: format(existing.date, "d. MMMM yyyy", { locale: de }),
        newValue: format(new Date(validated.date), "d. MMMM yyyy", { locale: de }),
      });
    }
    if (validated.startTime !== existing.startTime) {
      changes.push({ field: "Startzeit", oldValue: existing.startTime, newValue: validated.startTime });
    }
    if (validated.endTime !== existing.endTime) {
      changes.push({ field: "Endzeit", oldValue: existing.endTime, newValue: validated.endTime });
    }
    if (validated.address !== existing.address) {
      changes.push({ field: "Adresse", oldValue: existing.address, newValue: validated.address });
    }

    // Team-Zuordnung ersetzen, falls mitgeschickt (leere Liste = kein Team)
    const newTeamIds =
      validated.teamIds !== undefined ? normalizeTeamIds(validated.teamIds) : undefined;
    if (newTeamIds !== undefined) {
      if (!keepsOwnTeam(session.user, existing, newTeamIds)) {
        return NextResponse.json({ error: KEEP_OWN_TEAM_ERROR }, { status: 400 });
      }
      if (removesForeignTeam(session.user, existing, newTeamIds)) {
        audit("ACCESS_DENIED", session.user.id, { actionId: id, route: "PUT /api/actions/[id] (Team entfernen)" });
        return NextResponse.json({ error: REMOVE_FOREIGN_TEAM_ERROR }, { status: 403 });
      }
      if (!(await teamsExist(newTeamIds))) {
        return NextResponse.json({ error: UNKNOWN_TEAM_ERROR }, { status: 400 });
      }
    }

    const action = await prisma.action.update({
      where: { id },
      data: {
        title: validated.title,
        // Wie die Kategorie bewusst nicht in `changes`: eine korrigierte
        // Beschreibung soll keine Aenderungs-Mails an alle Angemeldeten
        // ausloesen. Fehlt das Feld, bleibt sie unveraendert (undefined).
        description: validated.description,
        date: new Date(validated.date),
        startTime: validated.startTime,
        endTime: validated.endTime,
        address: validated.address,
        latitude,
        longitude,
        districtId: validated.districtId,
        // Bewusst nicht in `changes`: eine Kategorie-Korrektur ist eine reine
        // Verwaltungsangabe und darf weder Aenderungs-Mails ausloesen noch den
        // Status auf CHANGED setzen.
        category: validated.category,
        contactName: validated.contactName,
        contactEmail: validated.contactEmail,
        contactPhone: validated.contactPhone,
        maxParticipants: validated.maxParticipants || null,
        status: changes.length > 0 ? "CHANGED" : existing.status,
        ...(newTeamIds !== undefined
          ? {
              teams: {
                deleteMany: {},
                create: newTeamIds.map((teamId) => ({ teamId })),
              },
            }
          : {}),
      },
      include: { district: true },
    });

    // Diese Adresse bekommt taeglich die Kontaktdaten aller Angemeldeten.
    // Eine Aenderung ist damit ein Weg, auf dem Daten die App verlassen:
    // protokollieren (nur die Aktion, nie die Adresse).
    if (validated.contactEmail !== existing.contactEmail) {
      audit("CONTACT_CHANGED", session.user.id, { actionId: id });
    }

    // Send change notification to all registrants
    if (changes.length > 0 && existing.signups.length > 0) {
      for (const signup of existing.signups) {
        const emailData = changeEmail(
          {
            title: action.title,
            date: action.date,
            startTime: action.startTime,
            endTime: action.endTime,
            address: action.address,
            contactName: action.contactName,
            contactEmail: action.contactEmail,
            contactPhone: action.contactPhone,
          },
          changes,
          signup.cancelToken ?? undefined
        );
        await sendEmail({
          to: signup.email,
          subject: emailData.subject,
          html: emailData.html,
          type: "CHANGE",
          actionId: action.id,
        });
      }
    }

    return NextResponse.json(action);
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
    audit("ACCESS_DENIED", session.user.id, { route: "DELETE /api/actions/[id]" });
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  const { id } = await params;

  const existing = await prisma.action.findUnique({
    where: { id },
  });

  if (!existing) {
    return NextResponse.json({ error: "Aktion nicht gefunden" }, { status: 404 });
  }

  await prisma.action.delete({ where: { id } });
  audit("ACTION_DELETED", session.user.id, { actionId: id });

  return NextResponse.json({ message: "Aktion gelöscht" });
}
