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
 * and staging is an instance whose address starts with "staging.".
 */
function testEnvironment(env: Env): TestEnvironment | null {
  if (env.NODE_ENV === "development") return "development";
  const url = env.NEXTAUTH_URL ?? "";
  return URL.canParse(url) && new URL(url).hostname.startsWith("staging.") ? "staging" : null;
}

export function platformConfig(env: Env = process.env) {
  const text = (name: string) => env[name]?.trim() || undefined;
  const required = (name: (typeof REQUIRED_PLATFORM_VARIABLES)[number]) => text(name) ?? "";
  return {
    environment: testEnvironment(env),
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
    mapTileProvider:
      text("MAP_TILE_PROVIDER") ?? "FOSSGIS e.V. (OpenStreetMap Deutschland), Server in Deutschland und Finnland",
    mapTileProviderPrivacyUrl: text("MAP_TILE_PROVIDER_PRIVACY_URL") ?? "https://www.fossgis.de/datenschutzerklärung/",
  };
}

/** Everything that must stop a production server from starting */
export function platformProblems(env: Env): string[] {
  const problems = REQUIRED_PLATFORM_VARIABLES.filter((name) => !env[name]?.trim()).map((name) => `${name} is missing`);
  try {
    tileSourceForCsp(platformConfig(env).mapTileUrl);
  } catch (error) {
    problems.push((error as Error).message);
  }
  return problems;
}
