/**
 * Configuration check at server start (src/instrumentation.ts)
 */
import { describe, it, expect } from "vitest";
import { checkConfig } from "@/lib/config-check";
import { PLATFORM_ENV } from "../chapter-fixtures";

const VALID = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  NEXTAUTH_URL: "https://actions.example.org",
  NEXTAUTH_SECRET: "x".repeat(32),
  CRON_SECRET: "y".repeat(32),
  SMTP_HOST: "smtp.example.org",
  ...PLATFORM_ENV,
};

describe("checkConfig", () => {
  it("complete configuration → no errors", () => {
    expect(checkConfig(VALID)).toEqual([]);
  });

  it.each([
    ["DATABASE_URL", undefined],
    ["NEXTAUTH_URL", undefined],
    ["NEXTAUTH_URL", "not-a-url"],
    ["NEXTAUTH_SECRET", "too-short"],
    ["CRON_SECRET", undefined],
    ["CRON_SECRET", "z".repeat(31)],
    // Every login starts with an email
    ["SMTP_HOST", ""],
    // No sender, or legal texts without a name
    ...Object.keys(PLATFORM_ENV).map((name): [string, string] => [name, ""]),
    ["NEXT_PUBLIC_MAP_TILE_URL", "http://tiles.example.org/{z}/{x}/{y}.png"],
  ])("%s = %s → error", (key, value) => {
    const errors = checkConfig({ ...VALID, [key]: value });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(key);
  });

  it("AUTH_SECRET is enough instead of NEXTAUTH_SECRET", () => {
    const errors = checkConfig({ ...VALID, NEXTAUTH_SECRET: undefined, AUTH_SECRET: "a".repeat(32) });
    expect(errors).toEqual([]);
  });
});
