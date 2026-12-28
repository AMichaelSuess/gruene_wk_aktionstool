import { platformProblems } from "@/lib/platform-config";

/**
 * Configuration checked once at server start (see src/instrumentation.ts).
 *
 * Returns the problems that must stop a production server from starting. The
 * settings of the chapter are checked in src/lib/startup.ts. Missing values would otherwise fail
 * silently or dangerously: without NEXTAUTH_URL, unsubscribe links (with
 * valid tokens) would point to another server; without CRON_SECRET the cron
 * endpoints are locked; without SMTP_HOST nobody gets a login link.
 */
export function checkConfig(env: Record<string, string | undefined> = process.env): string[] {
  const errors: string[] = [];

  if (!env.DATABASE_URL) errors.push("DATABASE_URL is missing");

  const url = env.NEXTAUTH_URL;
  if (!url) {
    errors.push("NEXTAUTH_URL is missing (base of every link in emails)");
  } else {
    try {
      new URL(url);
    } catch {
      errors.push("NEXTAUTH_URL is not a valid URL");
    }
  }

  const secret = env.AUTH_SECRET || env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) {
    errors.push("NEXTAUTH_SECRET (or AUTH_SECRET) is missing or shorter than 32 characters");
  }

  if (!env.CRON_SECRET || env.CRON_SECRET.length < 32) {
    errors.push("CRON_SECRET is missing or shorter than 32 characters");
  }

  // Every login starts with an email, so without a mail server nobody gets in
  if (!env.SMTP_HOST) errors.push("SMTP_HOST is missing (nobody could log in without the login email)");

  return [...errors, ...platformProblems(env)];
}
