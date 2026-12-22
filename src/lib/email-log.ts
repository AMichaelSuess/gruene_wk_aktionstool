/**
 * The values of `EmailLog.status`, a free-text column: "SENT", "FAILED:
 * <error>" or, for UNSUBSCRIBE entries, "UNSUBSCRIBED: <first> <last>".
 * No imports, so tests that mock `@/lib/email` still get the real values.
 */

export const STATUS_SENT = "SENT";

export function failedStatus(error: unknown): string {
  return `FAILED: ${error instanceof Error ? error.message : "Unknown error"}`;
}

export function unsubscribedStatus(firstName: string, lastName: string): string {
  return `UNSUBSCRIBED: ${firstName} ${lastName}`;
}

/** The name in an unsubscribe status: everything after the first ": ". */
export function unsubscribedName(status: string): { firstName: string; lastName: string } {
  const separator = status.indexOf(": ");
  const name = separator < 0 ? status : status.slice(separator + 2);
  const [firstName = "", ...rest] = name.split(" ");
  return { firstName, lastName: rest.join(" ") };
}
