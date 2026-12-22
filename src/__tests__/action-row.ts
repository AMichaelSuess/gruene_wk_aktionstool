/**
 * The database row an action form becomes, for tests that send a request
 * body and need the stored action to match it.
 *
 * The form still sends German keys (`titel`, `datum` …), the row has the
 * schema's names. Spreading the body into a row would keep the body's keys
 * unnoticed (TypeScript doesn't check spread keys), so the mapping is
 * spelled out here once.
 */
import type { ActionInput } from "@/lib/validators";
import type { MockRow } from "./prisma-mock";

export function actionRow(body: Partial<ActionInput>): MockRow<"action"> {
  return {
    title: body.title,
    description: body.description,
    date: body.date === undefined ? undefined : new Date(body.date),
    startTime: body.startTime,
    endTime: body.endTime,
    address: body.address,
    districtId: body.districtId,
    category: body.category,
    contactName: body.contactName,
    contactEmail: body.contactEmail,
    contactPhone: body.contactPhone,
    maxParticipants: body.maxParticipants,
  };
}
