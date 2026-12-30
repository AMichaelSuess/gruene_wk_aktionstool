import { describeError, log, logError } from "./log";

/** Scanners call made-up addresses below /api/auth/, e.g. /api/auth/.env */
const FROM_SCANNERS = ["UnknownAction", "InvalidProvider"];

/** A cookie nobody can read any more, e.g. after a new NEXTAUTH_SECRET: the person just has to log in again */
const isUnreadableCookie = (original: Error) =>
  original.message === "no matching decryption secret" || ("code" in original && typeof original.code === "string" && /^ERR_JW/.test(original.code));

/**
 * Error logger for Auth.js. A rejected login (wrong password, unknown or
 * locked account) is normal operation, but Auth.js reports it as an error
 * with a stack trace. It is left out here: src/lib/credentials.ts writes
 * LOGIN_FAILED and LOGIN_LOCKED to the audit log instead.
 */
export function logAuthError(error: Error) {
  // Auth.js errors carry their name in `type`, `name` can be minified
  const type = "type" in error && typeof error.type === "string" ? error.type : error.name;
  if (type === "CredentialsSignin") return;
  if (FROM_SCANNERS.includes(type)) return log.debug("AUTH_ERROR", { type, message: describeError(error).message });

  // The original error, e.g. from the database, is wrapped in the cause
  const cause = error.cause;
  const wrapped = cause && typeof cause === "object" && "err" in cause ? cause.err : undefined;
  const original = wrapped instanceof Error ? wrapped : error;
  logError(type === "MissingCSRF" || isUnreadableCookie(original) ? "warn" : "error", "AUTH_ERROR", original, { type });
}
