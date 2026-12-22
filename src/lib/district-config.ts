/**
 * Central configuration for chapter-specific values.
 * Every value can be overridden via environment variables.
 * Defaults: BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte.
 */

/**
 * Reads an environment variable. Until every instance has switched to the
 * English names, the German name from before the rename still works.
 */
function env(name: string, legacyName: string): string | undefined {
  return process.env[name] || process.env[legacyName];
}

interface DistrictConfig {
  number: number;
  name: string;
}

function parseDistricts(): DistrictConfig[] {
  const json = env("DISTRICTS_JSON", "WAHLKREISE_JSON");
  if (json) {
    try {
      // The configured JSON names the number "nummer" (still accepted) or "number"
      const parsed = JSON.parse(json) as { number?: number; "nummer"?: number; name: string }[];
      return parsed.map(({ number, "nummer": legacyNumber, name }) => ({ number: (number ?? legacyNumber) as number, name }));
    } catch {
      console.error("DISTRICTS_JSON ist kein gültiges JSON, verwende Defaults");
    }
  }
  return [
    { number: 1, name: "Charité, Oranienburger Tor, Zionskirchplatz" },
    { number: 2, name: "Alexanderplatz, Engelbecken, Leipziger Platz" },
    { number: 3, name: "Südliches Moabit, Hansaviertel, Großer Tiergarten" },
    { number: 4, name: "Nördliches Moabit, Westhafen" },
    { number: 5, name: "Schillerpark, Rehberge" },
    { number: 6, name: "Soldiner Straße, an der Panke entlang" },
    { number: 7, name: "Humboldthain, Nettelbeckplatz" },
  ];
}

export const districtConfig = {
  // Organization
  // Both names appear in the headers (client components), hence NEXT_PUBLIC_:
  // the full name as long as it fits, otherwise the short name
  orgShortName: process.env.NEXT_PUBLIC_ORG_SHORT_NAME || "B90/GRÜNE Berlin-Mitte",
  orgFullName: process.env.NEXT_PUBLIC_ORG_FULL_NAME || "BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte",
  orgLegalName: process.env.ORG_LEGAL_NAME || "BÜNDNIS 90/DIE GRÜNEN Kreisverband Berlin-Mitte",
  orgResponsible: process.env.ORG_RESPONSIBLE || "Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte",
  orgSubtitle: process.env.ORG_SUBTITLE || "Kreisvorstand",
  orgTeamNames: process.env.ORG_TEAM_NAMES || "Annalena, Florian, Lara, Linus, Madlen und Timur",

  // Hero of the start page (only in themes with a campaign hero, e.g. emerald;
  // the photo belongs to the theme, see src/lib/theme.ts)
  heroTitle: process.env.NEXT_PUBLIC_HERO_TITLE || "Mach mit im Wahlkampf!",
  heroText:
    process.env.NEXT_PUBLIC_HERO_TEXT ||
    "Ob Infostand, Haustür oder Plakatieren: Jede helfende Hand zählt. Wir freuen uns auf dich!",

  // Contact
  contactEmail: process.env.CONTACT_EMAIL || "info@gruene-mitte.de",
  websiteUrl: process.env.WEBSITE_URL || "www.gruene-mitte.de",
  imprintUrl: env("IMPRINT_URL", "IMPRESSUM_URL") || "https://gruene-mitte.de/impressum",

  // Address
  addressStreet: process.env.ADDRESS_STREET || "Tegeler Straße 31",
  addressPostalCode: process.env.ADDRESS_POSTAL_CODE || "13353",
  addressCity: process.env.ADDRESS_CITY || "Berlin",

  // Geocoding: city appended to addresses
  geocodingCity: process.env.GEOCODING_CITY || process.env.ADDRESS_CITY || "Berlin",

  // Data protection officer
  dpoName: env("DPO_NAME", "DSB_NAME") || "SCO-CON:SULT",
  dpoStreet: env("DPO_STREET", "DSB_STREET") || "Hauptstraße 27",
  dpoPostalCode: env("DPO_POSTAL_CODE", "DSB_POSTAL_CODE") || "53604",
  dpoCity: env("DPO_CITY", "DSB_CITY") || "Bad Honnef",
  // With a contact form, email and phone are optional – then without the Berlin fallback
  dpoEmail: env("DPO_EMAIL", "DSB_EMAIL") || (env("DPO_CONTACT_URL", "DSB_CONTACT_URL") ? "" : "datenschutz@gruene-berlin.de"),
  dpoPhone: env("DPO_PHONE", "DSB_PHONE") || (env("DPO_CONTACT_URL", "DSB_CONTACT_URL") ? "" : "02224/988290"),
  dpoContactUrl: env("DPO_CONTACT_URL", "DSB_CONTACT_URL") || "",

  // Supervisory authority
  supervisoryAuthorityName: env("SUPERVISORY_AUTHORITY_NAME", "AUFSICHT_NAME") || "Berliner Beauftragte für Datenschutz und Informationsfreiheit",
  supervisoryAuthorityStreet: env("SUPERVISORY_AUTHORITY_STREET", "AUFSICHT_STREET") || "Alt-Moabit 59–61",
  supervisoryAuthorityPostalCode: env("SUPERVISORY_AUTHORITY_POSTAL_CODE", "AUFSICHT_POSTAL_CODE") || "10555",
  supervisoryAuthorityCity: env("SUPERVISORY_AUTHORITY_CITY", "AUFSICHT_CITY") || "Berlin",
  supervisoryAuthorityPhone: env("SUPERVISORY_AUTHORITY_PHONE", "AUFSICHT_PHONE") || "030 / 138 89-0",
  supervisoryAuthorityEmail: env("SUPERVISORY_AUTHORITY_EMAIL", "AUFSICHT_EMAIL") || "mailbox@datenschutz-berlin.de",
  supervisoryAuthorityUrl: env("SUPERVISORY_AUTHORITY_URL", "AUFSICHT_URL") || "https://www.datenschutz-berlin.de",

  // Data processors
  hostingProvider: process.env.HOSTING_PROVIDER || "Hetzner Online GmbH",
  hostingAddress: process.env.HOSTING_ADDRESS || "Industriestr. 25, 91710 Gunzenhausen",
  hostingLocation: process.env.HOSTING_LOCATION || "Deutschland",
  hostingPrivacyUrl: process.env.HOSTING_PRIVACY_URL || "https://www.hetzner.com/de/legal/privacy-policy",
  emailProvider: process.env.EMAIL_PROVIDER || "Verdigado eG",
  emailProviderPrivacyUrl: process.env.EMAIL_PROVIDER_PRIVACY_URL || "https://www.verdigado.com/datenschutz",

  // Tile server of the map (independently responsible, not a data processor).
  // Must match NEXT_PUBLIC_MAP_TILE_URL, see src/lib/map-config.ts
  mapTileProvider:
    process.env.MAP_TILE_PROVIDER ||
    "FOSSGIS e.V. (OpenStreetMap Deutschland), Server in Deutschland und Finnland",
  mapTileProviderPrivacyUrl:
    process.env.MAP_TILE_PROVIDER_PRIVACY_URL || "https://www.fossgis.de/datenschutzerklärung/",

  // Other
  privacyPolicyDate: env("PRIVACY_POLICY_DATE", "DATENSCHUTZ_STAND") || "März 2026",
  accountDeletionDate: process.env.ACCOUNT_DELETION_DATE || "31. Oktober 2026",

  // Districts
  districts: parseDistricts(),
};

export function getDistrictCount(): number {
  return districtConfig.districts.length;
}
