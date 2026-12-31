/**
 * What belongs to the server and not to a chapter. The companies that process the
 * data are the same wherever the app runs, so they are in the code; the privacy
 * policies name them. The sender address comes from the environment.
 */
import type { TestEnvironment } from "@/lib/environment";

type Env = Record<string, string | undefined>;

/** Whoever changes one of them also has to check the text of the privacy policy around it, in both languages */
export const PLATFORM = {
  /** Runs the app for all chapters. The name is the "Rechtlicher Name" of its own chapter, see operatorOf() */
  operator: { name: "BÜNDNIS 90/DIE GRÜNEN Kreisverband Leipzig", address: "Hohe Straße 58, 04107 Leipzig" },
  hostingProvider: "netcup GmbH",
  hostingAddress: "Emmy-Noether-Straße 10, 76131 Karlsruhe",
  hostingLocation: "Deutschland",
  hostingPrivacyUrl: "https://www.netcup.com/de/kontakt/datenschutzerklaerung",
  /** Stores the backup copies of the database, see docs/deployment/coolify-deployment.md */
  backupProvider: "Hetzner Online GmbH",
  backupAddress: "Industriestr. 25, 91710 Gunzenhausen",
  backupLocation: "Falkenstein, Deutschland",
  backupPrivacyUrl: "https://www.hetzner.com/de/legal/privacy-policy/",
  emailProvider: "Verdigado eG",
  emailProviderPrivacyUrl: "https://www.verdigado.com/datenschutz",
  /** Of the map in src/lib/map-config.ts; the privacy policies have its name */
  mapTileProviderPrivacyUrl: "https://www.fossgis.de/datenschutzerklärung/",
};

/** Sender address of all chapters. checkConfig() makes sure that a production server has one */
export const senderAddress = (env: Env = process.env) => env.EMAIL_FROM?.trim() ?? "";

/**
 * null in production. Follows from what is set anyway: `next dev` sets NODE_ENV,
 * and staging is an instance whose chapters have addresses that start with "staging.".
 */
export function testEnvironment({ hostname }: { hostname: string }, env: Env = process.env): TestEnvironment | null {
  if (env.NODE_ENV === "development") return "development";
  return hostname.startsWith("staging.") ? "staging" : null;
}

/** Who runs the app for this chapter, for its privacy policy; null for the chapter that runs it itself */
export const operatorOf = ({ legalName }: { legalName: string }) => (legalName === PLATFORM.operator.name ? null : PLATFORM.operator);
