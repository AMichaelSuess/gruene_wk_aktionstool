/**
 * Environment of the E2E server and of the test helpers.
 *
 * Takes only the database URL from the local .env. Everything else in it
 * is blanked, so the golden masters in e2e/golden.spec.ts don't depend on how
 * this machine is configured: e2e/prepare-db.ts writes the settings of
 * Berlin-Mitte into the database. Always points at a separate database and never at
 * a real mail server.
 */
import { existsSync, readFileSync } from "fs";
import { parseEnv } from "util";
import { BERLIN_MITTE_ENV, PLATFORM_ENV } from "../src/__tests__/chapter-fixtures";

const localVariables: Record<string, string | undefined> = existsSync(".env")
  ? parseEnv(readFileSync(".env", "utf8"))
  : {};
const KEPT_FROM_ENV = ["DATABASE_URL", "E2E_DATABASE_URL"];
// Child processes of the E2E server already have them (from e2eEnv)
for (const name of KEPT_FROM_ENV) {
  const value = localVariables[name];
  if (value !== undefined && process.env[name] === undefined) process.env[name] = value;
}

// An empty value hides the .env entry from Next.js (it never overrides a set
// variable), and an empty value counts as not set.
const hidden = Object.fromEntries(
  Object.keys(localVariables)
    .filter((name) => !KEPT_FROM_ENV.includes(name))
    .map((name) => [name, ""]),
);

export const E2E_PORT = 3300;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
export const E2E_DIST_DIR = ".next-e2e";
// e2e/smtp-sink.ts, the mail server of all chapters
export const E2E_SMTP_PORT = 3325;
/** The second chapter, from prisma/demo-chapter.ts. Only browsers find it: Node.js needs the name in the Host header */
export const MUSTERSTADT_URL = `http://musterstadt.localhost:${E2E_PORT}`;

function e2eDatabaseUrl(): string {
  if (process.env.E2E_DATABASE_URL) return process.env.E2E_DATABASE_URL;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing in .env");
  const url = new URL(process.env.DATABASE_URL);
  // Child processes of the E2E server already get the E2E URL as DATABASE_URL
  if (!url.pathname.endsWith("_e2e")) url.pathname = `${url.pathname.replace(/^\//, "")}_e2e`;
  return url.toString();
}

export const E2E_DATABASE_URL = e2eDatabaseUrl();

// prepare-db.ts wipes this database: refuse anything that is not a test database
if (!new URL(E2E_DATABASE_URL).pathname.endsWith("_e2e")) {
  throw new Error(`The E2E database name must end in "_e2e": ${new URL(E2E_DATABASE_URL).pathname}`);
}

export const e2eEnv: Record<string, string> = {
  ...hidden,
  ...PLATFORM_ENV,
  DATABASE_URL: E2E_DATABASE_URL,
  NEXTAUTH_URL: E2E_BASE_URL,
  AUTH_TRUST_HOST: "true",
  NEXT_DIST_DIR: E2E_DIST_DIR,
  // The first chapter runs the platform, so only the policy of the second one names it
  OPERATOR_NAME: BERLIN_MITTE_ENV.ORG_LEGAL_NAME,
  OPERATOR_ADDRESS: "Tegeler Straße 31, 13353 Berlin",
  // e2e/smtp-sink.ts: mails to most addresses fail at once and are logged as FAILED in EmailLog
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(E2E_SMTP_PORT),
  SMTP_SECURE: "false",
  SMTP_USER: "",
  SMTP_PASSWORD: "",
  // Startup check in production mode requires these
  NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET || "e2e-secret-e2e-secret-e2e-secret-e2e",
  CRON_SECRET: process.env.CRON_SECRET || "e2e-cron-secret-e2e-cron-secret-e2e",
};

// Specs that import app modules (e.g. email templates) see what the server sees
Object.assign(process.env, e2eEnv);
