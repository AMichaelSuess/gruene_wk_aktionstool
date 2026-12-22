import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseExcelFile, convertDateToISO, xlsxUncompressedSize } from "@/lib/excel";
import { DATE_IN_PAST_ERROR, excelRowSchema, type ExcelRowInput } from "@/lib/validators";
import { todayInBerlin } from "@/lib/aktion-zeit";
import { geocodeAddress } from "@/lib/geocoding";
import { normalizeTeamIds, teamsExist, UNKNOWN_TEAM_ERROR } from "@/lib/aktion-teams";
import {
  ALL_DISTRICTS_LABEL,
  DISTRICT_LABEL,
  findDistrict,
  formatDistrict,
  isAllDistricts,
} from "@/lib/wahlkreis-label";
import { audit, logServerError } from "@/lib/audit";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB unpacked
const MAX_ROWS = 2000;
// Geocoding ist auf 1 Anfrage/s gedrosselt und die Warteschlange ist fuer alle
// gemeinsam. Ohne Grenze wuerde ein grosser Import das Anlegen und Bearbeiten
// von Aktionen fuer alle anderen bis zu ~35 Minuten aufhalten.
const MAX_GEOCODED_ADDRESSES = 100;
const FILE_TOO_LARGE = "Datei zu groß (höchstens 5 MB)";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  // Reject oversized requests before the form data is buffered
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 64 * 1024) {
    return NextResponse.json({ error: FILE_TOO_LARGE }, { status: 413 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Keine Datei hochgeladen" }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: FILE_TOO_LARGE }, { status: 413 });
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return NextResponse.json({ error: "Bitte eine Excel-Datei im Format .xlsx hochladen" }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();

    // A small zip can expand to gigabytes; check the declared size first
    const unpacked = xlsxUncompressedSize(buffer);
    if (unpacked === null) {
      return NextResponse.json({ error: "Die Datei ist keine gültige Excel-Datei (.xlsx)" }, { status: 400 });
    }
    if (unpacked > MAX_UNCOMPRESSED_BYTES) {
      return NextResponse.json({ error: FILE_TOO_LARGE }, { status: 413 });
    }

    const rows = await parseExcelFile(buffer);
    if (rows.length > MAX_ROWS) {
      return NextResponse.json(
        { error: `Zu viele Zeilen (höchstens ${MAX_ROWS} pro Datei)` },
        { status: 400 }
      );
    }

    // Spalte "Wahlkreis" (Nummer oder Name) einem vorhandenen Eintrag zuordnen;
    // "alle" ergibt null (Aktion für alle Wahlkreise)
    const districts = await prisma.district.findMany({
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
        // Bereinigte Beschreibung (Zeilenumbrueche vereinheitlicht, leer = null)
        description: validation.success ? (validation.data.description ?? null) : null,
        valid: validation.success,
        errors: validation.success
          ? []
          : validation.error.issues.map((e) =>
              e.path[0] === "district" ? districtError(row.district, districts) : e.message
            ),
      };
    });

    // Wie beim Anlegen im Formular: ab heute (Berliner Datum)
    const today = todayInBerlin();
    for (const result of results) {
      if (result.valid && convertDateToISO(result.row.date) < today) {
        result.valid = false;
        result.errors.push(DATE_IN_PAST_ERROR);
      }
    }

    // Team-Namen aus der Spalte "Teams" in IDs uebersetzen (Gross-/Kleinschreibung egal)
    const allTeams = await prisma.team.findMany({ select: { id: true, name: true } });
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
          result.errors.push(`Unbekanntes Team: ${name}`);
        }
      }
      rowTeamIds.set(result.index, [...new Set(ids)]);
    }

    // Check for duplicates against existing Aktionen
    for (const result of results) {
      if (!result.valid) continue;
      const isoDate = convertDateToISO(result.row.date);
      const existing = await prisma.action.findFirst({
        where: {
          title: result.row.title,
          date: new Date(isoDate),
          startTime: result.row.startTime,
        },
      });
      if (existing) {
        result.valid = false;
        result.errors.push("Duplikat: Eine Aktion mit diesem Titel, Datum und Startzeit existiert bereits");
      }
    }

    // If import=true in query, actually create the actions
    const doImport = formData.get("import") === "true";

    if (doImport) {
      const validRows = results.filter((r) => r.valid);

      if (validRows.length === 0) {
        return NextResponse.json({ error: "Keine gültigen Zeilen" }, { status: 400 });
      }

      // Beim Hochladen gewaehlte Teams gelten fuer alle Zeilen ohne eigene
      // "Teams"-Angabe. Admins duerfen bewusst keins waehlen; bei Experts wird
      // ohne Auswahl das eigene Team gesetzt.
      let defaultTeamIds = normalizeTeamIds(formData.getAll("teamIds"));
      const ownTeamIds = session.user.teamIds ?? [];
      if (defaultTeamIds.length === 0 && session.user.role === "EXPERT" && ownTeamIds.length > 0) {
        defaultTeamIds = [ownTeamIds[0]];
      }
      if (!(await teamsExist(defaultTeamIds))) {
        return NextResponse.json({ error: UNKNOWN_TEAM_ERROR }, { status: 400 });
      }

      const created = [];
      const geoCache = new Map<string, Awaited<ReturnType<typeof geocodeAddress>>>();
      let withoutCoordinates = 0;

      for (const { row, index, description } of validRows) {
        const teamIds = rowTeamIds.get(index) ?? defaultTeamIds;
        const isoDate = convertDateToISO(row.date);
        const districtId = rowDistrictIds.get(index);

        if (districtId === undefined) continue;

        // Geocode
        let latitude: number | null = null;
        let longitude: number | null = null;
        // Same address only once per import (geocoding is throttled to 1/s);
        // beyond the limit, Aktionen are saved without a map point
        if (!geoCache.has(row.address)) {
          if (geoCache.size < MAX_GEOCODED_ADDRESSES) {
            geoCache.set(row.address, await geocodeAddress(row.address));
          } else {
            withoutCoordinates++;
          }
        }
        const geo = geoCache.get(row.address);
        if (geo) {
          latitude = geo.latitude;
          longitude = geo.longitude;
        }

        const action = await prisma.action.create({
          data: {
            title: row.title,
            description: description,
            date: new Date(isoDate),
            startTime: row.startTime,
            endTime: row.endTime,
            address: row.address,
            latitude,
            longitude,
            districtId: districtId,
            // Zeile wurde bereits gegen excelRowSchema validiert, daher ist der
            // Wert garantiert ein gueltiger AktionKategorie-Enumwert.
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
      }

      audit("ACTIONS_IMPORTED", session.user.id, {
        count: created.length,
        rows: rows.length,
        withoutCoordinates,
        teamIds: defaultTeamIds,
      });

      const notice =
        withoutCoordinates > 0
          ? ` ${withoutCoordinates} Aktion(en) haben noch keinen Kartenpunkt, weil höchstens ${MAX_GEOCODED_ADDRESSES} verschiedene Adressen pro Import gesucht werden. Er wird ergänzt, sobald die Aktion bearbeitet und gespeichert wird.`
          : "";
      return NextResponse.json({
        message: `${created.length} Aktion(en) importiert.${notice}`,
        created: created.length,
        total: rows.length,
        withoutCoordinates,
      });
    }

    // Preview mode: return validation results
    return NextResponse.json({ results, total: rows.length });
  } catch (error) {
    logServerError("POST /api/actions/import", error);
    return NextResponse.json({ error: "Fehler beim Verarbeiten der Datei" }, { status: 500 });
  }
}

function districtError(
  value: number | string | undefined,
  districts: { number: number; name: string }[]
): string {
  if (value === undefined || String(value).trim() === "") return `${DISTRICT_LABEL} fehlt`;
  const possible = [...districts.map((dist) => formatDistrict(dist)), ALL_DISTRICTS_LABEL].join(", ");
  return `${DISTRICT_LABEL} „${value}“ unbekannt (möglich: ${possible})`;
}
