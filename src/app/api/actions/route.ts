import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { initialen } from "@/lib/initialen";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { ZodError } from "zod";
import { aktionSchema, bulkKategorieSchema } from "@/lib/validators";
import { isKategorieValue } from "@/lib/kategorien";
import { geocodeAddress } from "@/lib/geocoding";
import { hatBegonnen } from "@/lib/aktion-zeit";
import { parseAktionIds } from "@/lib/filter-params";
import { logServerError } from "@/lib/audit";
import {
  TEAMS_INCLUDE,
  expertAktionWhere,
  flattenTeams,
  normalizeTeamIds,
  teamsExist,
  UNBEKANNTES_TEAM_FEHLER,
} from "@/lib/aktion-teams";

// Rate limiting for public GET endpoint (SEC-05)
const isRateLimited = createRateLimiter(60, 60 * 1000); // per minute, list endpoint

function parseIsoDate(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const LIST_INCLUDE = {
  district: true,
  _count: { select: { signups: true } },
  teams: TEAMS_INCLUDE,
} satisfies Prisma.ActionInclude;

type ListAktion = ReturnType<typeof flattenTeams<Prisma.ActionGetPayload<{ include: typeof LIST_INCLUDE }>>>;

// Public view: never expose the contact person's email/phone or internal user IDs.
// The public pages only show the contact person's initials.
function publicView({ contactEmail: _e, contactPhone: _t, createdById: _c, ...publicAktion }: ListAktion) {
  return { ...publicAktion, contactName: initialen(publicAktion.contactName) };
}

// Declared, because TypeScript would drop the full list from an inferred
// return type: it has every field of the public one (see src/lib/api.ts)
type GetResponse = NextResponse<ListAktion[] | ReturnType<typeof publicView>[] | { error: string }>;

// GET: Public listing (active actions) or authenticated (team-filtered)
export async function GET(req: NextRequest): Promise<GetResponse> {
  if (isRateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "Zu viele Anfragen. Bitte versuche es spaeter erneut." },
      { status: 429 }
    );
  }

  const session = await auth();
  const { searchParams } = new URL(req.url);

  const wahlkreis = searchParams.get("district");
  const datum = searchParams.get("from");
  const datumBis = searchParams.get("to");
  const tageszeit = searchParams.get("timeOfDay");
  const kategorie = searchParams.get("category");
  const teamId = searchParams.get("teamId");
  const isPublic = searchParams.get("public") === "true";
  // Geteilter Link ("Mit dir geteilt"): nur diese Aktionen
  const geteilteIds = parseAktionIds(searchParams.get("actions"));

  let where: Prisma.ActionWhereInput = {};
  const datumFilter: Prisma.DateTimeFilter = {};

  // Public: only active/changed, future actions
  if (!session || isPublic) {
    where.status = { in: ["ACTIVE", "CHANGED"] };
    datumFilter.gte = new Date(new Date().toISOString().split("T")[0]);
  } else if (session.user.role === "EXPERT") {
    where = expertAktionWhere(session.user);
  }

  // Filters
  if (geteilteIds.length > 0) {
    where.id = { in: geteilteIds };
  }

  if (teamId && session?.user.role === "ADMIN") {
    where.teams = { some: { teamId } };
  }

  if (wahlkreis) {
    // Ignore anything that is not a whole number (would make Prisma throw)
    const wahlkreisNummern = wahlkreis.split(",").map(Number).filter(Number.isInteger);
    if (wahlkreisNummern.length > 0) {
      // Aktionen fuer alle Wahlkreise (ohne Wahlkreis) gehoeren zu jedem Filter.
      // Als AND-Eintrag, weil `where` fuer Experts schon ein OR enthaelt.
      const and = where.AND === undefined ? [] : Array.isArray(where.AND) ? where.AND : [where.AND];
      where.AND = [
        ...and,
        { OR: [{ district: { number: { in: wahlkreisNummern } } }, { districtId: null }] },
      ];
    }
  }

  if (kategorie) {
    const kategorien = kategorie
      .split(",")
      .map((k) => k.trim())
      .filter(isKategorieValue);
    if (kategorien.length > 0) {
      where.category = { in: kategorien };
    }
  }

  // Invalid dates are ignored instead of making Prisma throw
  const von = parseIsoDate(datum);
  if (von) {
    datumFilter.gte = von;
    const bis = parseIsoDate(datumBis);
    if (bis) {
      datumFilter.lte = bis;
    }
  }
  if (Object.keys(datumFilter).length > 0) {
    where.date = datumFilter;
  }

  const aktionen = await prisma.action.findMany({
    where,
    include: LIST_INCLUDE,
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });

  // Filter by tageszeit client-side (based on startzeit); supports multiple values (comma-separated)
  let filtered = aktionen.map(flattenTeams);

  // Aktionen ausblenden, deren Startzeit bereits erreicht wurde (nur für öffentliche Ansicht)
  if (!session || isPublic) {
    const now = new Date();
    filtered = filtered.filter((a) => !hatBegonnen(a, now));
  }

  if (tageszeit) {
    const tagszeiten = tageszeit.split(",");
    filtered = filtered.filter((a) => {
      const hour = parseInt(a.startTime.split(":")[0], 10);
      return tagszeiten.some((tz) => {
        if (tz === "vormittags") return hour < 10;
        if (tz === "tagsueber") return hour >= 10 && hour < 16;
        if (tz === "abends") return hour >= 16;
        return false;
      });
    });
  }

  if (!session || isPublic) {
    return NextResponse.json(filtered.map(publicView));
  }

  return NextResponse.json(filtered);
}

// POST: Create new action (authenticated)
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  try {
    const body: unknown = await req.json();
    const validated = aktionSchema.parse(body);

    // Geocode address if no coordinates provided
    let latitude = validated.latitude;
    let longitude = validated.longitude;
    if (!latitude || !longitude) {
      const geo = await geocodeAddress(validated.adresse);
      if (geo) {
        latitude = geo.latitude;
        longitude = geo.longitude;
      }
    }

    // Admins und Experts duerfen beliebige Teams zuordnen (z. B. Themen-Team
    // + Bezirks-Team). Admins duerfen bewusst keins waehlen; bei Experts wird
    // ohne Auswahl das eigene Team gesetzt.
    let teamIds = normalizeTeamIds(validated.teamIds);
    if (teamIds.length === 0 && session.user.role === "EXPERT" && session.user.teamIds?.length > 0) {
      teamIds = [session.user.teamIds[0]];
    }
    if (!(await teamsExist(teamIds))) {
      return NextResponse.json({ error: UNBEKANNTES_TEAM_FEHLER }, { status: 400 });
    }

    const aktion = await prisma.action.create({
      data: {
        title: validated.titel,
        description: validated.beschreibung ?? null,
        date: new Date(validated.datum),
        startTime: validated.startzeit,
        endTime: validated.endzeit,
        address: validated.adresse,
        latitude,
        longitude,
        districtId: validated.wahlkreisId,
        category: validated.kategorie,
        contactName: validated.ansprechpersonName,
        contactEmail: validated.ansprechpersonEmail,
        contactPhone: validated.ansprechpersonTelefon,
        maxParticipants: validated.maxTeilnehmer || null,
        createdById: session.user.id,
        teams: { create: teamIds.map((teamId) => ({ teamId })) },
      },
      include: { district: true },
    });

    return NextResponse.json(aktion, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) {
      const firstMessage = error.issues[0]?.message ?? "Validierungsfehler";
      return NextResponse.json({ error: firstMessage, details: error }, { status: 400 });
    }
    logServerError("POST /api/actions", error);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}


/**
 * PATCH: Kategorie mehrerer Aktionen auf einmal setzen.
 *
 * Bewusst ohne aktionSchema und ohne Datumspruefung — auch vergangene Aktionen
 * muessen nachtraeglich umkategorisiert werden koennen. Es werden keine E-Mails
 * verschickt und der Status bleibt unveraendert.
 */
export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  try {
    const body: unknown = await req.json();
    const validated = bulkKategorieSchema.parse(body);

    const where: Prisma.ActionWhereInput = { id: { in: validated.ids } };

    // Team-Isolation: EXPERT darf nur Aktionen seiner Teams oder selbst
    // angelegte umkategorisieren
    if (session.user.role === "EXPERT") {
      Object.assign(where, expertAktionWhere(session.user));
    }

    const result = await prisma.action.updateMany({
      where,
      data: { category: validated.kategorie },
    });

    return NextResponse.json({ count: result.count });
  } catch (error) {
    if (error instanceof ZodError) {
      const firstMessage = error.issues[0]?.message ?? "Validierungsfehler";
      return NextResponse.json({ error: firstMessage, details: error }, { status: 400 });
    }
    logServerError("PATCH /api/actions", error);
    return NextResponse.json({ error: "Serverfehler" }, { status: 500 });
  }
}
