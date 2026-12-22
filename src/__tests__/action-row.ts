/**
 * The database row an action form becomes, for tests that send a request
 * body and need the stored action to match it.
 *
 * The form still sends German keys (`titel`, `datum` …), the row has the
 * schema's names. Spreading the body into a row would keep the body's keys
 * unnoticed (TypeScript doesn't check spread keys), so the mapping is
 * spelled out here once.
 */
import type { AktionInput } from "@/lib/validators";
import type { MockRow } from "./prisma-mock";

export function actionRow(body: Partial<AktionInput>): MockRow<"action"> {
  return {
    title: body.titel,
    description: body.beschreibung,
    date: body.datum === undefined ? undefined : new Date(body.datum),
    startTime: body.startzeit,
    endTime: body.endzeit,
    address: body.adresse,
    districtId: body.wahlkreisId,
    category: body.kategorie,
    contactName: body.ansprechpersonName,
    contactEmail: body.ansprechpersonEmail,
    contactPhone: body.ansprechpersonTelefon,
    maxParticipants: body.maxTeilnehmer,
  };
}
