import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireStaff, staffSession } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { initials } from "@/lib/initials";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { ZodError } from "zod";
import { actionUpdateSchema } from "@/lib/validators";
import { getChapterSettings } from "@/lib/chapter-settings";
import { geocodeAddress } from "@/lib/geocoding";
import { sendEmail } from "@/lib/email";
import { audit, logServerError } from "@/lib/audit";
import { changeEmail, type ActionChange } from "@/lib/email-templates";
import { recipientLocales } from "@/lib/recipient-locale";
import {
  TEAMS_INCLUDE,
  districtExists,
  flattenTeams,
  hasActionAccess,
  keepsOwnTeam,
  removesForeignTeam,
  normalizeTeamIds,
  teamsExist,
} from "@/lib/action-teams";
import type { ApiErrorBody } from "@/lib/api-errors";
import { isAdmin } from "@/lib/roles";
import { apiError, rateLimited, validationError } from "@/lib/api-response";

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
type GetResponse = NextResponse<DetailAction | ReturnType<typeof publicView> | ApiErrorBody>;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<GetResponse> {
  if (isRateLimited(clientIp(req))) {
    return rateLimited("GET /api/actions/[id]");
  }
  const db = await currentDb();

  const { id } = await params;

  const found = await db.action.findUnique({
    where: { id },
    include: DETAIL_INCLUDE,
  });

  if (!found) {
    return apiError("actionNotFound", 404);
  }
  const action = flattenTeams(found);

  // Contact details only for people who may work on this action; everyone
  // else (anonymous visitors, experts of other teams) gets the public view
  const session = await staffSession();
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
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  const { id } = await params;

  const existing = await db.action.findUnique({
    where: { id },
    include: { signups: true, teams: { select: { teamId: true } } },
  });

  if (!existing) {
    return apiError("actionNotFound", 404);
  }

  // Experts: only actions of one of their teams or ones they created
  if (!hasActionAccess(session.user, existing)) {
    audit("ACCESS_DENIED", session.user.id, { chapterId: db.chapterId, actionId: id, route: "PUT /api/actions/[id]" });
    return apiError("forbidden", 403);
  }

  try {
    const body: unknown = await req.json();
    // Stored as midnight UTC of the calendar day
    const previousDate = existing.date.toISOString().slice(0, 10);
    const validated = actionUpdateSchema(previousDate).parse(body);

    let latitude = validated.latitude;
    let longitude = validated.longitude;
    // New address, or no map point yet (e.g. from a large import)
    const withoutCoordinates = existing.latitude == null || existing.longitude == null;
    if ((validated.address !== existing.address || withoutCoordinates) && (!latitude || !longitude)) {
      const geo = await geocodeAddress(await getChapterSettings(), validated.address);
      // Not found: null, otherwise the map point of the old address would stay
      latitude = geo?.latitude ?? null;
      longitude = geo?.longitude ?? null;
    }

    // Track changes for notification
    const changes: ActionChange[] = [];
    if (validated.date !== previousDate) {
      changes.push({ field: "date", oldValue: existing.date, newValue: new Date(validated.date) });
    }
    if (validated.startTime !== existing.startTime) {
      changes.push({ field: "startTime", oldValue: existing.startTime, newValue: validated.startTime });
    }
    if (validated.endTime !== existing.endTime) {
      changes.push({ field: "endTime", oldValue: existing.endTime, newValue: validated.endTime });
    }
    if (validated.address !== existing.address) {
      changes.push({ field: "address", oldValue: existing.address, newValue: validated.address });
    }

    // Replace the team assignment if sent (empty list = no team)
    const newTeamIds =
      validated.teamIds !== undefined ? normalizeTeamIds(validated.teamIds) : undefined;
    if (newTeamIds !== undefined) {
      if (!keepsOwnTeam(session.user, existing, newTeamIds)) {
        return apiError("keepOwnTeam", 400);
      }
      if (removesForeignTeam(session.user, existing, newTeamIds)) {
        audit("ACCESS_DENIED", session.user.id, { chapterId: db.chapterId, actionId: id, route: "PUT /api/actions/[id] (remove team)" });
        return apiError("removeForeignTeam", 403);
      }
      if (!(await teamsExist(db, newTeamIds))) {
        return apiError("unknownTeam", 400);
      }
    }

    if (!(await districtExists(db, validated.districtId))) {
      return apiError("unknownDistrict", 400);
    }

    // A cancelled action stays cancelled, and nobody hears of changes to it:
    // everyone signed up was told that it doesn't take place. To bring it back:
    // POST /api/actions/[id]/reactivate, whose email has the current details
    const announced = changes.length > 0 && existing.status !== "CANCELLED";

    const action = await db.action.update({
      where: { id },
      data: {
        title: validated.title,
        // Like the category, deliberately not in `changes`: a corrected
        // description should not trigger change emails to everyone signed
        // up. If the field is missing, it stays unchanged (undefined).
        description: validated.description,
        date: new Date(validated.date),
        startTime: validated.startTime,
        endTime: validated.endTime,
        address: validated.address,
        latitude,
        longitude,
        districtId: validated.districtId,
        // Deliberately not in `changes`: a category correction is purely
        // administrative and must neither trigger change emails nor set the
        // status to CHANGED.
        category: validated.category,
        contactName: validated.contactName,
        contactEmail: validated.contactEmail,
        contactPhone: validated.contactPhone,
        maxParticipants: validated.maxParticipants || null,
        status: announced ? "CHANGED" : existing.status,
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

    audit("ACTION_UPDATED", session.user.id, {
      chapterId: db.chapterId,
      actionId: id,
      // Those that people who signed up are told about
      changes: changes.map(({ field }) => field),
      teamIds: newTeamIds,
      emails: announced ? existing.signups.length : 0,
    });

    // This address receives the contact details of everyone signed up daily.
    // A change is therefore a way for data to leave the app: log it (only
    // the action, never the address).
    if (validated.contactEmail !== existing.contactEmail) {
      audit("CONTACT_CHANGED", session.user.id, { chapterId: db.chapterId, actionId: id });
    }

    // Send change notification to all registrants
    if (announced && existing.signups.length > 0) {
      const chapter = await getChapterSettings();
      const localeFor = await recipientLocales(chapter, existing.signups.map(({ email }) => email));
      for (const signup of existing.signups) {
        const emailData = changeEmail(
          localeFor(signup.email, signup.locale),
          chapter,
          signup.firstName,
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
          chapter,
          to: signup.email,
          ...emailData,
          type: "CHANGE",
          actionId: action.id,
        });
      }
    }

    return NextResponse.json(action);
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    logServerError("PUT /api/actions/[id]", error);
    return apiError("serverError", 500);
  }
}

// DELETE: delete the action permanently (admins only, no emails). Cancelling
// with a notification to those signed up: POST /api/actions/[id]/cancel.
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  if (!isAdmin(session.user)) {
    audit("ACCESS_DENIED", session.user.id, { chapterId: db.chapterId, route: "DELETE /api/actions/[id]" });
    return apiError("forbidden", 403);
  }

  const { id } = await params;

  const existing = await db.action.findUnique({
    where: { id },
  });

  if (!existing) {
    return apiError("actionNotFound", 404);
  }

  await db.action.delete({ where: { id } });
  audit("ACTION_DELETED", session.user.id, { chapterId: db.chapterId, actionId: id });

  return NextResponse.json({ message: "Action deleted" });
}
