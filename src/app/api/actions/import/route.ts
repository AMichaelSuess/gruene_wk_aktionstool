import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { parseExcelFile, convertDateToISO, xlsxUncompressedSize } from "@/lib/excel";
import { excelRowSchema, type ExcelRowInput } from "@/lib/validators";
import { todayInBerlin } from "@/lib/action-time";
import { getChapterSettings } from "@/lib/chapter-settings";
import { geocodeAddress } from "@/lib/geocoding";
import { normalizeTeamIds, teamsExist } from "@/lib/action-teams";
import { findDistrict, isAllDistricts } from "@/lib/district-match";
import type { ValidationIssue } from "@/lib/api-errors";
import { audit, logServerError } from "@/lib/audit";
import { isAdmin } from "@/lib/roles";
import { apiError, toIssues } from "@/lib/api-response";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB unpacked
const MAX_ROWS = 2000;
// Geocoding is throttled to 1 request/s and the queue is shared by everyone.
// Without a limit, a large import would hold up creating and editing actions
// for everyone else for up to ~35 minutes.
const MAX_GEOCODED_ADDRESSES = 100;

export async function POST(req: NextRequest) {
  const session = await requireStaff();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  // Reject oversized requests before the form data is buffered
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 64 * 1024) {
    return apiError("fileTooLarge", 413);
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return apiError("noFile", 400);
    }
    if (file.size > MAX_FILE_BYTES) {
      return apiError("fileTooLarge", 413);
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return apiError("notXlsx", 400);
    }

    const buffer = await file.arrayBuffer();

    // A small zip can expand to gigabytes; check the declared size first
    const unpacked = xlsxUncompressedSize(buffer);
    if (unpacked === null) {
      return apiError("invalidXlsx", 400);
    }
    if (unpacked > MAX_UNCOMPRESSED_BYTES) {
      return apiError("fileTooLarge", 413);
    }

    const rows = await parseExcelFile(buffer);
    if (rows.length > MAX_ROWS) {
      return apiError("tooManyRows", 400, { limit: MAX_ROWS });
    }

    // Match the column "Wahlkreis" (number or name) to an existing entry;
    // "alle" gives null (action for all districts)
    const districts = await db.district.findMany({
      select: { id: true, number: true, name: true },
      orderBy: { number: "asc" },
    });
    const rowDistrictIds = new Map<number, string | null>();

    // Validate each row
    const results = rows.map((row, index) => {
      const all = isAllDistricts(row.district);
      const district = all ? undefined : findDistrict(row.district, districts);
      if (all) rowDistrictIds.set(index, null);
      else if (district) rowDistrictIds.set(index, district.id);
      const validation = excelRowSchema.safeParse({ ...row, district: all ? null : district?.number });
      return {
        index,
        row,
        // Cleaned-up description (line breaks normalized, empty = null)
        description: validation.success ? (validation.data.description ?? null) : null,
        valid: validation.success,
        errors: validation.success
          ? []
          : toIssues(validation.error).map((issue) =>
              issue.field === "district" ? districtIssue(row.district, districts) : issue
            ),
      };
    });

    // As when creating in the form: from today (Berlin date)
    const today = todayInBerlin();
    for (const result of results) {
      if (result.valid && convertDateToISO(result.row.date) < today) {
        result.valid = false;
        result.errors.push({ field: "date", rule: "dateInPast" });
      }
    }

    // Translate team names from the column "Teams" into IDs (case doesn't matter)
    const allTeams = await db.team.findMany({ select: { id: true, name: true } });
    const teamIdByName = new Map(allTeams.map((t) => [t.name.trim().toLowerCase(), t.id]));
    const rowTeamIds = new Map<number, string[]>();

    for (const result of results) {
      if (!result.valid || !result.row.teams?.length) continue;
      const ids: string[] = [];
      for (const name of result.row.teams) {
        const teamId = teamIdByName.get(name.toLowerCase());
        if (teamId) {
          ids.push(teamId);
        } else {
          result.valid = false;
          result.errors.push({ field: "teams", rule: "unknownTeam", value: name });
        }
      }
      rowTeamIds.set(result.index, [...new Set(ids)]);
    }

    // Check for duplicates against existing actions
    for (const result of results) {
      if (!result.valid) continue;
      const isoDate = convertDateToISO(result.row.date);
      const existing = await db.action.findFirst({
        where: {
          title: result.row.title,
          date: new Date(isoDate),
          startTime: result.row.startTime,
        },
      });
      if (existing) {
        result.valid = false;
        result.errors.push({ field: "title", rule: "duplicate" });
      }
    }

    // If import=true in query, actually create the actions
    const doImport = formData.get("import") === "true";

    if (doImport) {
      const validRows = results.filter((r) => r.valid);

      if (validRows.length === 0) {
        return apiError("noValidRows", 400);
      }

      // Teams chosen when uploading apply to all rows without their own
      // "Teams" entry. Admins may deliberately choose none; for experts,
      // their own team is set if nothing is selected.
      let defaultTeamIds = normalizeTeamIds(formData.getAll("teamIds"));
      const ownTeamIds = session.user.teamIds ?? [];
      if (defaultTeamIds.length === 0 && !isAdmin(session.user) && ownTeamIds.length > 0) {
        defaultTeamIds = [ownTeamIds[0]];
      }
      if (!(await teamsExist(db, defaultTeamIds))) {
        return apiError("unknownTeam", 400);
      }

      const created = [];
      const geoCache = new Map<string, Awaited<ReturnType<typeof geocodeAddress>>>();
      // Over the limit, so not looked up
      let withoutCoordinates = 0;
      // Looked up, but the service doesn't know the address
      const notFound: { id: string; title: string; address: string }[] = [];
      const chapter = await getChapterSettings();

      for (const { row, index, description } of validRows) {
        const teamIds = rowTeamIds.get(index) ?? defaultTeamIds;
        const isoDate = convertDateToISO(row.date);
        const districtId = rowDistrictIds.get(index);

        if (districtId === undefined) continue;

        // Geocode
        let latitude: number | null = null;
        let longitude: number | null = null;
        // Same address only once per import (geocoding is throttled to 1/s);
        // beyond the limit, actions are saved without a map point
        if (!geoCache.has(row.address)) {
          if (geoCache.size < MAX_GEOCODED_ADDRESSES) {
            geoCache.set(row.address, await geocodeAddress(chapter, row.address));
          } else {
            withoutCoordinates++;
          }
        }
        const geo = geoCache.get(row.address);
        if (geo) {
          latitude = geo.latitude;
          longitude = geo.longitude;
        }

        const action = await db.action.create({
          data: {
            chapterId: db.chapterId,
            title: row.title,
            description: description,
            date: new Date(isoDate),
            startTime: row.startTime,
            endTime: row.endTime,
            address: row.address,
            latitude,
            longitude,
            districtId: districtId,
            // The row was already validated against excelRowSchema, so the
            // value is guaranteed to be a valid ActionCategory enum value.
            category: row.category as ExcelRowInput["category"],
            contactName: row.contactName,
            contactEmail: row.contactEmail,
            contactPhone: row.contactPhone,
            maxParticipants: row.maxParticipants || null,
            createdById: session.user.id,
            teams: { create: teamIds.map((teamId) => ({ teamId })) },
          },
        });

        created.push(action);
        if (geo === null) notFound.push({ id: action.id, title: row.title, address: row.address });
      }

      audit("ACTIONS_IMPORTED", session.user.id, {
chapterId: db.chapterId,
        count: created.length,
        rows: rows.length,
        withoutCoordinates,
        notFound: notFound.length,
        teamIds: defaultTeamIds,
      });

      return NextResponse.json({
        message: `Imported ${created.length} action(s)`,
        created: created.length,
        total: rows.length,
        withoutCoordinates,
        notFound,
        geocodeLimit: MAX_GEOCODED_ADDRESSES,
      });
    }

    // Preview mode: return validation results
    return NextResponse.json({ results, total: rows.length });
  } catch (error) {
    logServerError("POST /api/actions/import", error);
    return apiError("importFailed", 500);
  }
}

function districtIssue(
  value: number | string | undefined,
  districts: { number: number; name: string }[]
): ValidationIssue {
  if (value === undefined || String(value).trim() === "") return { field: "district", rule: "missing" };
  return {
    field: "district",
    rule: "unknownDistrict",
    value: String(value),
    districts: districts.map(({ number, name }) => ({ number, name })),
  };
}
