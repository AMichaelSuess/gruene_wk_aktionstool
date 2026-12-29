/**
 * Configuration check at server start (src/instrumentation.ts)
 */
import { describe, it, expect } from "vitest";
import { checkConfig } from "@/lib/config-check";
import { emailProviderOf } from "@/lib/platform-config";
import { PLATFORM_ENV } from "../chapter-fixtures";

const VALID = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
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

  const PROFILE = {
    SMTP_PROFILE_LEIPZIG_HOST: "smtp.example.org",
    SMTP_PROFILE_LEIPZIG_USER: "leipzig",
    SMTP_PROFILE_LEIPZIG_PASSWORD: "secret-value",
    SMTP_PROFILE_LEIPZIG_PROVIDER: "Mail eG",
    SMTP_PROFILE_LEIPZIG_PROVIDER_PRIVACY_URL: "https://mail.example/privacy",
  };

  it("the mail server of a chapter must be complete", () => {
    expect(checkConfig({ ...VALID, ...PROFILE })).toEqual([]);
    for (const name of Object.keys(PROFILE)) expect(checkConfig({ ...VALID, ...PROFILE, [name]: " " })).toEqual([`${name} is missing`]);
  });

  it.each(["SMTP_PROFILE_LEIPZIG_HOSTNAME", "SMTP_PROFILE_leipzig_HOST", "SMTP_PROFILE_HOST"])("%s → error, or nobody would notice the typo", (name) => {
    expect(checkConfig({ ...VALID, [name]: "secret-value" })).toEqual([expect.stringContaining(`${name} is unknown`)]);
  });

  it("the privacy policy names who sends the emails of the chapter", () => {
    const env = { ...VALID, ...PROFILE };
    expect(emailProviderOf({ smtpProfile: null }, env).emailProvider).toBe(PLATFORM_ENV.EMAIL_PROVIDER);
    expect(emailProviderOf({ smtpProfile: "LEIPZIG" }, env)).toEqual({ emailProvider: "Mail eG", emailProviderPrivacyUrl: "https://mail.example/privacy" });
  });

  it("AUTH_SECRET is enough instead of NEXTAUTH_SECRET", () => {
    const errors = checkConfig({ ...VALID, NEXTAUTH_SECRET: undefined, AUTH_SECRET: "a".repeat(32) });
    expect(errors).toEqual([]);
  });
});
