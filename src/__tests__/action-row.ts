/**
 * The database row an action form becomes, for tests that send a request
 * body and need the stored action to match it.
 *
 * The body sends the date as a string, the row holds a `Date`, and the body
 * may carry keys the row doesn't have (`teamIds`). Spreading the body into a
 * row would keep such keys unnoticed (TypeScript doesn't check spread keys),
 * so the mapping is spelled out here once.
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
