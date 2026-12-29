/**
 * Settings that belong to the server and not to a chapter: hosting, email
 * provider and map tiles. They come from the environment when the server starts.
 *
 * Read by a computed name on purpose: Next.js replaces a literal
 * `process.env.NEXT_PUBLIC_…` with the value from the build.
 */
import type { TestEnvironment } from "@/lib/environment";
import { DEFAULT_MAP_ATTRIBUTION, DEFAULT_MAP_TILE_URL, tileSourceForCsp } from "@/lib/map-config";

type Env = Record<string, string | undefined>;

/** Without these, the privacy policy would name the wrong companies or emails would have no sender */
export const REQUIRED_PLATFORM_VARIABLES = [
  "EMAIL_FROM",
  "HOSTING_PROVIDER",
  "HOSTING_ADDRESS",
  "HOSTING_LOCATION",
  "HOSTING_PRIVACY_URL",
  "EMAIL_PROVIDER",
  "EMAIL_PROVIDER_PRIVACY_URL",
] as const;

/**
 * null in production. Follows from what is set anyway: `next dev` sets NODE_ENV,
 * and staging is an instance whose chapters have addresses that start with "staging.".
 */
export function testEnvironment({ hostname }: { hostname: string }, env: Env = process.env): TestEnvironment | null {
  if (env.NODE_ENV === "development") return "development";
  return hostname.startsWith("staging.") ? "staging" : null;
}

export function platformConfig(env: Env = process.env) {
  const text = (name: string) => env[name]?.trim() || undefined;
  const required = (name: (typeof REQUIRED_PLATFORM_VARIABLES)[number]) => text(name) ?? "";
  return {
    emailFrom: required("EMAIL_FROM"),
    hostingProvider: required("HOSTING_PROVIDER"),
    hostingAddress: required("HOSTING_ADDRESS"),
    hostingLocation: required("HOSTING_LOCATION"),
    hostingPrivacyUrl: required("HOSTING_PRIVACY_URL"),
    emailProvider: required("EMAIL_PROVIDER"),
    emailProviderPrivacyUrl: required("EMAIL_PROVIDER_PRIVACY_URL"),
    // Whoever changes the tile server also sets the attribution and the
    // provider for the privacy policy
    mapTileUrl: text("NEXT_PUBLIC_MAP_TILE_URL") ?? DEFAULT_MAP_TILE_URL,
    // Leaflet inserts it as HTML. Comes only from the environment, never from
    // the database: nobody may be able to put HTML into the page
    mapAttribution: text("NEXT_PUBLIC_MAP_ATTRIBUTION") ?? DEFAULT_MAP_ATTRIBUTION,
    // Without a value, the privacy policy names the provider of the default map
    mapTileProvider: text("MAP_TILE_PROVIDER"),
    mapTileProviderPrivacyUrl: text("MAP_TILE_PROVIDER_PRIVACY_URL") ?? "https://www.fossgis.de/datenschutzerklärung/",
  };
}

/** Mail servers of single chapters: SMTP_PROFILE_<NAME>_HOST and so on, chosen by name in the settings */
const PROFILE_VARIABLE = /^SMTP_PROFILE_([A-Z0-9]+)_(HOST|PORT|SECURE|USER|PASSWORD|PROVIDER|PROVIDER_PRIVACY_URL)$/;
const REQUIRED_IN_PROFILE = ["HOST", "USER", "PASSWORD", "PROVIDER", "PROVIDER_PRIVACY_URL"];

/** The names of the profiles that are set */
export function smtpProfiles(env: Env = process.env): string[] {
  const names = Object.keys(env).filter((name) => env[name]?.trim()).map((name) => PROFILE_VARIABLE.exec(name)?.[1]);
  return [...new Set(names.filter((name) => name !== undefined))].sort();
}

/** Access data of a mail server; null = the one of the platform */
export function smtpServer(profile: string | null, env: Env = process.env) {
  if (profile !== null && !smtpProfiles(env).includes(profile)) throw new Error(`The SMTP profile ${profile} is not set`);
  const prefix = profile === null ? "SMTP" : `SMTP_PROFILE_${profile}`;
  return {
    host: env[`${prefix}_HOST`],
    port: Number(env[`${prefix}_PORT`]) || 587,
    secure: env[`${prefix}_SECURE`] === "true",
    user: env[`${prefix}_USER`],
    password: env[`${prefix}_PASSWORD`],
  };
}

/** Who sends the emails of a chapter, for its privacy policy */
export function emailProviderOf({ smtpProfile }: { smtpProfile: string | null }, env: Env = process.env) {
  const { emailProvider, emailProviderPrivacyUrl } = platformConfig(env);
  if (smtpProfile === null) return { emailProvider, emailProviderPrivacyUrl };
  return {
    emailProvider: env[`SMTP_PROFILE_${smtpProfile}_PROVIDER`]?.trim() || emailProvider,
    emailProviderPrivacyUrl: env[`SMTP_PROFILE_${smtpProfile}_PROVIDER_PRIVACY_URL`]?.trim() || emailProviderPrivacyUrl,
  };
}

/** Everything that must stop a production server from starting */
export function platformProblems(env: Env): string[] {
  const problems = REQUIRED_PLATFORM_VARIABLES.filter((name) => !env[name]?.trim()).map((name) => `${name} is missing`);
  for (const name of Object.keys(env)) {
    // Otherwise a typo would only show when the first email isn't sent
    if (name.startsWith("SMTP_PROFILE_") && !PROFILE_VARIABLE.test(name)) {
      problems.push(`${name} is unknown: SMTP_PROFILE_<NAME>_HOST etc., the name with capital letters and digits only`);
    }
  }
  for (const profile of smtpProfiles(env)) {
    const missing = REQUIRED_IN_PROFILE.map((key) => `SMTP_PROFILE_${profile}_${key}`).filter((name) => !env[name]?.trim());
    problems.push(...missing.map((name) => `${name} is missing`));
  }
  try {
    tileSourceForCsp(platformConfig(env).mapTileUrl);
  } catch (error) {
    problems.push((error as Error).message);
  }
  return problems;
}
