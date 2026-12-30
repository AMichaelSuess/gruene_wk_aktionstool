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

/**
 * Who runs the app for the chapters (OPERATOR_NAME, OPERATOR_ADDRESS), for their privacy
 * policies. Null if nobody is named or the chapter runs it itself: then the name is its
 * legal name.
 */
export function operatorOf({ legalName }: { legalName: string }, env: Env = process.env) {
  const name = env.OPERATOR_NAME?.trim();
  const address = env.OPERATOR_ADDRESS?.trim();
  return name && address && name !== legalName ? { name, address } : null;
}

export const hasOperator = (env: Env = process.env) => !!env.OPERATOR_NAME?.trim() && !!env.OPERATOR_ADDRESS?.trim();

/** Everything that must stop a production server from starting */
export function platformProblems(env: Env): string[] {
  const problems = REQUIRED_PLATFORM_VARIABLES.filter((name) => !env[name]?.trim()).map((name) => `${name} is missing`);
  if (!!env.OPERATOR_NAME?.trim() !== !!env.OPERATOR_ADDRESS?.trim()) problems.push("OPERATOR_NAME and OPERATOR_ADDRESS belong together, one of them is missing");
  try {
    tileSourceForCsp(platformConfig(env).mapTileUrl);
  } catch (error) {
    problems.push((error as Error).message);
  }
  return problems;
}
