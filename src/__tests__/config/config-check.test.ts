/**
 * Configuration check at server start (src/instrumentation.ts)
 */
import { describe, it, expect } from "vitest";
import { checkConfig } from "@/lib/config-check";

const VALID = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  NEXTAUTH_URL: "https://actions.example.org",
  NEXTAUTH_SECRET: "x".repeat(32),
  CRON_SECRET: "y".repeat(32),
  SMTP_HOST: "smtp.example.org",
  EMAIL_FROM: "actions@example.org",
};

describe("checkConfig", () => {
  it("complete configuration → no errors, no warnings", () => {
    expect(checkConfig(VALID)).toEqual({ errors: [], warnings: [] });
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
  ])("%s = %s → error", (key, value) => {
    const { errors } = checkConfig({ ...VALID, [key]: value });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(key);
  });

  it("AUTH_SECRET is enough instead of NEXTAUTH_SECRET", () => {
    const { errors } = checkConfig({ ...VALID, NEXTAUTH_SECRET: undefined, AUTH_SECRET: "a".repeat(32) });
    expect(errors).toEqual([]);
  });

  it("missing EMAIL_FROM is allowed but produces a warning", () => {
    const { errors, warnings } = checkConfig({ ...VALID, EMAIL_FROM: "" });
    expect(errors).toEqual([]);
    expect(warnings[0]).toContain("EMAIL_FROM");
  });
});
