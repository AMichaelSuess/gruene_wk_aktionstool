/**
 * Environment variables of two chapters, as they were set before the settings
 * moved into the database. Tests run them through the real import.
 */
import type { ChapterInfo } from "@/lib/chapter";
import { resolveSettings } from "@/lib/chapter-defaults";
import { FIRST_CHAPTER_ID, readChapterVariables, readPlatformDefaults, type Env } from "@/lib/chapter-import";

/** What the app showed without any configuration until December 2026: the golden masters are recorded with it */
export const BERLIN_MITTE_ENV = {
  NEXT_PUBLIC_ORG_SHORT_NAME: "B90/GRÜNE Berlin-Mitte",
  NEXT_PUBLIC_ORG_FULL_NAME: "BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte",
  ORG_LEGAL_NAME: "BÜNDNIS 90/DIE GRÜNEN Kreisverband Berlin-Mitte",
  ORG_RESPONSIBLE: "Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte",
  ORG_SUBTITLE: "Kreisvorstand",
  ORG_TEAM_NAMES: "Annalena, Florian, Lara, Linus, Madlen und Timur",
  EMAIL_FROM_NAME: "Kreisvorstand B90/GRÜNE Berlin-Mitte",
  CONTACT_EMAIL: "info@gruene-mitte.de",
  WEBSITE_URL: "www.gruene-mitte.de",
  IMPRINT_URL: "https://gruene-mitte.de/impressum",
  ADDRESS_STREET: "Tegeler Straße 31",
  ADDRESS_POSTAL_CODE: "13353",
  ADDRESS_CITY: "Berlin",
  NEXT_PUBLIC_MAP_CENTER: "52.5235,13.4115",
  NEXT_PUBLIC_MAP_ZOOM: "13",
  DPO_NAME: "SCO-CON:SULT",
  DPO_STREET: "Hauptstraße 27",
  DPO_POSTAL_CODE: "53604",
  DPO_CITY: "Bad Honnef",
  DPO_EMAIL: "datenschutz@gruene-berlin.de",
  DPO_PHONE: "02224/988290",
  SUPERVISORY_AUTHORITY_NAME: "Berliner Beauftragte für Datenschutz und Informationsfreiheit",
  SUPERVISORY_AUTHORITY_STREET: "Alt-Moabit 59–61",
  SUPERVISORY_AUTHORITY_POSTAL_CODE: "10555",
  SUPERVISORY_AUTHORITY_CITY: "Berlin",
  SUPERVISORY_AUTHORITY_PHONE: "030 / 138 89-0",
  SUPERVISORY_AUTHORITY_EMAIL: "mailbox@datenschutz-berlin.de",
  SUPERVISORY_AUTHORITY_URL: "https://www.datenschutz-berlin.de",
  PRIVACY_POLICY_DATE: "März 2026",
} satisfies Env;

/**
 * The production instance, from docs/deployment/coolify-deployment.md: city
 * districts without numbers, emerald theme, contact form of the data
 * protection officer, no GEOCODING_CITY.
 */
export const LEIPZIG_ENV = {
  NEXT_PUBLIC_ORG_SHORT_NAME: "B90/GRÜNE Leipzig",
  NEXT_PUBLIC_ORG_FULL_NAME: "BÜNDNIS 90/DIE GRÜNEN Leipzig",
  ORG_LEGAL_NAME: "BÜNDNIS 90/DIE GRÜNEN Kreisverband Leipzig",
  ORG_RESPONSIBLE: "Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Leipzig",
  ORG_SUBTITLE: "Wahlkampfteam",
  ORG_TEAM_NAMES: "Euer Wahlkampfteam",
  EMAIL_FROM_NAME: "BÜNDNIS 90/DIE GRÜNEN Leipzig",
  CONTACT_EMAIL: "info@gruene-leipzig.de",
  WEBSITE_URL: "gruene-leipzig.de",
  IMPRINT_URL: "https://gruene-leipzig.de/impressum/",
  ADDRESS_STREET: "Hohe Straße 58",
  ADDRESS_POSTAL_CODE: "04107",
  ADDRESS_CITY: "Leipzig",
  NEXT_PUBLIC_MAP_CENTER: "51.3397,12.3731",
  NEXT_PUBLIC_MAP_ZOOM: "12",
  NEXT_PUBLIC_DISTRICT_LABEL: "Stadtbezirk",
  NEXT_PUBLIC_DISTRICT_LABEL_PLURAL: "Stadtbezirke",
  NEXT_PUBLIC_DISTRICT_LABEL_SHORT: "Stadtbezirk",
  NEXT_PUBLIC_DISTRICT_NUMBERS: "false",
  NEXT_PUBLIC_THEME: "emerald",
  DPO_NAME: "Vetter Consulting",
  DPO_STREET: "Oschatzer Str. 46",
  DPO_POSTAL_CODE: "01127",
  DPO_CITY: "Dresden",
  DPO_CONTACT_URL: "https://gruene-sachsen.de/datenschutz/anfrage-zum-datenschutz/",
  SUPERVISORY_AUTHORITY_NAME: "Sächsische Datenschutz- und Transparenzbeauftragte",
  SUPERVISORY_AUTHORITY_STREET: "Maternistraße 17",
  SUPERVISORY_AUTHORITY_POSTAL_CODE: "01067",
  SUPERVISORY_AUTHORITY_CITY: "Dresden",
  SUPERVISORY_AUTHORITY_PHONE: "+49 351 85471-101",
  SUPERVISORY_AUTHORITY_EMAIL: "post@sdtb.sachsen.de",
  SUPERVISORY_AUTHORITY_URL: "https://www.datenschutz.sachsen.de",
  PRIVACY_POLICY_DATE: "Oktober 2026",
} satisfies Env;

/** Hosting, email provider and sender, which stay in the environment of the server */
export const PLATFORM_ENV = {
  EMAIL_FROM: "aktionen@gruene-mitte.de",
  HOSTING_PROVIDER: "Hetzner Online GmbH",
  HOSTING_ADDRESS: "Industriestr. 25, 91710 Gunzenhausen",
  HOSTING_LOCATION: "Deutschland",
  HOSTING_PRIVACY_URL: "https://www.hetzner.com/de/legal/privacy-policy",
  EMAIL_PROVIDER: "Verdigado eG",
  EMAIL_PROVIDER_PRIVACY_URL: "https://www.verdigado.com/datenschutz",
} satisfies Env;

/** The settings as the app uses them, without any platform defaults */
export function chapterFrom(env: Env, hostname = "actions.example.org"): ChapterInfo {
  const read = readChapterVariables(env);
  if (!read.ok) throw new Error(read.problems.join("\n"));
  const resolved = resolveSettings({ id: FIRST_CHAPTER_ID, hostname, ...read.settings }, readPlatformDefaults({}).defaults);
  if (!resolved.ok) throw new Error(`missing: ${resolved.missing.join(", ")}`);
  return resolved.chapter;
}

export const BERLIN_MITTE = chapterFrom(BERLIN_MITTE_ENV);
export const LEIPZIG = chapterFrom(LEIPZIG_ENV);
