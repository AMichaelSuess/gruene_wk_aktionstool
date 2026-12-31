/**
 * Two chapters for the tests: Berlin-Mitte, which the golden masters are recorded with,
 * and Leipzig, the first chapter of a new database.
 */
import type { ChapterInfo } from "@/lib/chapter";
import { resolveSettings } from "@/lib/chapter-defaults";
import type { ChapterSettingsData } from "@/lib/chapter-schema";
import { FIRST_CHAPTER, FIRST_CHAPTER_ID } from "@/lib/first-chapter";

export const BERLIN_MITTE_SETTINGS: ChapterSettingsData = {
  shortName: "B90/GRÜNE Berlin-Mitte",
  fullName: "BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte",
  legalName: "BÜNDNIS 90/DIE GRÜNEN Kreisverband Berlin-Mitte",
  responsibleBody: "Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte",
  subtitle: "Kreisvorstand",
  senderName: "Kreisvorstand B90/GRÜNE Berlin-Mitte",
  contactEmail: "info@gruene-mitte.de",
  websiteUrl: "www.gruene-mitte.de",
  imprintUrl: "https://gruene-mitte.de/impressum",
  addressStreet: "Tegeler Straße 31",
  addressPostalCode: "13353",
  addressCity: "Berlin",
  geocodingCity: "Berlin",
  mapLatitude: 52.5235,
  mapLongitude: 13.4115,
  mapZoom: 13,
  supervisoryAuthorityName: "Berliner Beauftragte für Datenschutz und Informationsfreiheit",
  supervisoryAuthorityStreet: "Alt-Moabit 59–61",
  supervisoryAuthorityPostalCode: "10555",
  supervisoryAuthorityCity: "Berlin",
  supervisoryAuthorityPhone: "030 / 138 89-0",
  supervisoryAuthorityEmail: "mailbox@datenschutz-berlin.de",
  supervisoryAuthorityUrl: "https://www.datenschutz-berlin.de",
  dpoName: "SCO-CON:SULT",
  dpoStreet: "Hauptstraße 27",
  dpoPostalCode: "53604",
  dpoCity: "Bad Honnef",
  dpoEmail: "datenschutz@gruene-berlin.de",
  dpoPhone: "02224/988290",
  dpoContactUrl: null,
  teamNames: "Annalena, Florian, Lara, Linus, Madlen und Timur",
  // Nothing chosen: the neutral values apply
  theme: null,
  defaultLanguage: null,
  districtType: null,
  showDistrictNumbers: null,
  privacyPolicyDate: new Date("2026-03-01T00:00:00Z"),
  embedDomains: [],
};

/** Replace the districts of the first chapter in the E2E tests */
export const BERLIN_MITTE_DISTRICTS = [
  { number: 1, name: "Charité, Oranienburger Tor, Zionskirchplatz" },
  { number: 2, name: "Alexanderplatz, Engelbecken, Leipziger Platz" },
  { number: 3, name: "Südliches Moabit, Hansaviertel, Großer Tiergarten" },
  { number: 4, name: "Nördliches Moabit, Westhafen" },
  { number: 5, name: "Schillerpark, Rehberge" },
  { number: 6, name: "Soldiner Straße, an der Panke entlang" },
  { number: 7, name: "Humboldthain, Nettelbeckplatz" },
];

/** The settings as the app uses them */
export const chapterFrom = (settings: ChapterSettingsData, hostname = "actions.example.org"): ChapterInfo =>
  resolveSettings({ id: FIRST_CHAPTER_ID, hostname, ...settings });

export const BERLIN_MITTE = chapterFrom(BERLIN_MITTE_SETTINGS);
export const LEIPZIG = chapterFrom(FIRST_CHAPTER);
