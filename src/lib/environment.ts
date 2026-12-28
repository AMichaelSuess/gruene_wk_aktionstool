/**
 * Marks everything that is not production, so nobody mistakes it for the real
 * app: a bar on every page and email, a prefix in titles and subjects.
 * src/lib/platform-config.ts decides which environment this is.
 */
import type { EmailTheme } from "@/lib/theme";

export type TestEnvironment = "development" | "staging";

const LABELS: Record<TestEnvironment, string> = { development: "DEV", staging: "STAGING" };
const PAGE_TEXTS: Record<TestEnvironment, string> = {
  development: "DEV – Lokale Entwicklung",
  staging: "STAGING – Dies ist ein Testsystem",
};
const EMAIL_TEXTS: Record<TestEnvironment, string> = {
  development: "DEV – Diese E-Mail kommt aus der lokalen Entwicklung",
  staging: "STAGING – Diese E-Mail kommt aus einem Testsystem",
};

/** Text of the bar on every page */
export function environmentText(environment: TestEnvironment): string {
  return PAGE_TEXTS[environment];
}

/** For titles and subjects: "[STAGING] Wahlkampfaktionen" */
export function labelled(text: string, environment: TestEnvironment | null): string {
  return environment ? `[${LABELS[environment]}] ${text}` : text;
}

/** Puts a bar at the top of a finished email; the text version is built from the same HTML */
export function withEnvironmentBar(html: string, environment: TestEnvironment | null, theme: EmailTheme): string {
  if (!environment) return html;
  const bar = `<div style="background-color:${theme[environment]};color:${theme.environmentText};font-family:${theme.fontFamily};font-size:14px;font-weight:700;line-height:1.4;padding:8px 16px;text-align:center;">${EMAIL_TEXTS[environment]}</div>`;
  return html.replace(/<body[^>]*>/, (body) => `${body}\n  ${bar}`);
}
