import crypto from "crypto";
import { cleaned, logError, writeLine, type Details, type LogLevel } from "./log";

export type AuditEvent =
  | "EXPORT_SIGNUPS"
  | "EXPORT_ACTIONS"
  | "EXPORT_STATISTICS"
  | "SIGNUP_DELETED"
  | "USER_CREATED"
  | "ACCOUNT_CREATED"
  | "CONSENT_GIVEN"
  | "ACCOUNT_KEPT"
  | "ACCOUNT_DELETION_NOTICE_SENT"
  | "USER_UPDATED"
  | "USER_DELETED"
  | "PASSWORD_CHANGED"
  | "PASSWORD_LINK_SENT"
  | "MEMBERSHIP_NOTICE_SENT"
  | "MEMBERSHIP_CREATED"
  | "PASSWORD_CHECK_FAILED"
  | "ACTION_CREATED"
  | "ACTION_UPDATED"
  | "ACTION_CANCELLED"
  | "ACTION_REACTIVATED"
  | "ACTIONS_RECATEGORIZED"
  | "ACTION_DELETED"
  | "TEAM_CREATED"
  | "TEAM_UPDATED"
  | "TEAM_DELETED"
  | "CONTACT_CHANGED"
  | "ACTIONS_IMPORTED"
  | "LOGIN_LINK_SENT"
  | "LOGIN_LINK_LIMITED"
  | "LOGIN_LINK_REFUSED"
  | "LOGIN_SUCCEEDED"
  | "LOGIN_FAILED"
  | "LOGIN_LOCKED"
  | "SETTINGS_CHANGED"
  | "CHAPTER_CREATED"
  | "CHAPTER_STATUS_CHANGED"
  | "DOMAINS_CHANGED"
  | "PLATFORM_ADMINS_CHANGED"
  | "ACCESS_DENIED";

// Somebody may be trying something. Everything else is "info"
const SUSPICIOUS: AuditEvent[] = ["ACCESS_DENIED", "LOGIN_FAILED", "LOGIN_LOCKED", "LOGIN_LINK_LIMITED", "PASSWORD_CHECK_FAILED"];

/** Which chapter it happened in; null for what concerns an account in all of its chapters */
type AuditDetails = Details & { chapterId: string | null };

/**
 * Writes one line per action that matters for security or data protection, so it can later
 * be traced who exported or changed what and when (DSGVO accountability, incident scoping).
 * LOG_LEVEL has no effect on these lines.
 *
 * Pass IDs, counts and field names only — never names, email addresses,
 * phone numbers, passwords or request bodies. `actorId` is null when nobody
 * is logged in (e.g. a failed login).
 */
export function audit(event: AuditEvent, actorId: string | null, { chapterId, ...details }: AuditDetails) {
  const level: LogLevel = SUSPICIOUS.includes(event) ? "warn" : "info";
  writeLine(level, event, { audit: true, actorId, ...(chapterId ? { chapterId } : {}), ...cleaned(details) });
}

/**
 * Pseudonym for an email address in log lines: the first 16 hex characters of
 * an HMAC-SHA256 keyed with the session secret. Lines about the same address
 * can be matched, but the address cannot be read from the log, nor recovered
 * by hashing a list of known addresses without the secret.
 */
export function emailPseudonym(email: string): string {
  const key = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";
  return crypto
    .createHmac("sha256", key)
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 16);
}

/** Logs an unexpected error, e.g. behind a 500 response, without the data it may quote (describeError() in ./log.ts) */
export function logServerError(route: string, error: unknown, details: Details = {}) {
  logError("error", "SERVER_ERROR", error, { route, ...details });
}
