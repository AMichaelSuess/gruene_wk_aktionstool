/**
 * Fills the settings a chapter left empty: from the platform defaults in the
 * environment, then from the neutral values below. Doesn't touch the database.
 */
import { FALLBACK_LOCALE } from "@/i18n/locales";
import type { ChapterInfo, DataProtectionOfficer } from "@/lib/chapter";
import { FIELDS_WITHOUT_BUILT_IN_DEFAULT, readPlatformDefaults, SETTING_VARIABLES, type Env } from "@/lib/chapter-import";
import type { ChapterSettingsData, PlatformDefaults } from "@/lib/chapter-schema";
import { originOf } from "@/lib/hosts";
import { toLocale } from "@/lib/language";
import type { ThemeName } from "@/lib/theme";

// Neutral values, right for every chapter
const BUILT_IN = {
  theme: "BRUTALIST",
  districtType: "ELECTORAL_DISTRICT",
  showDistrictNumbers: true,
  defaultLanguage: "DE",
  heroTitleDe: "Mach mit im Wahlkampf!",
  heroTextDe: "Ob Infostand, Haustür oder Plakatieren: Jede helfende Hand zählt. Wir freuen uns auf dich!",
  heroTitleEn: "Join our campaign!",
  heroTextEn: "Info stand, door-to-door or putting up posters: every helping hand counts. We look forward to meeting you!",
} as const;

const THEME_NAME: Record<NonNullable<ChapterSettingsData["theme"]>, ThemeName> = {
  BRUTALIST: "brutalist",
  EMERALD: "emerald",
};

/** All details from the same source, so the address of one officer never gets the email of another */
function dpoOf(source: PlatformDefaults): DataProtectionOfficer | null {
  if (!source.dpoName) return null;
  return {
    name: source.dpoName,
    street: source.dpoStreet ?? "",
    postalCode: source.dpoPostalCode ?? "",
    city: source.dpoCity ?? "",
    email: source.dpoEmail,
    phone: source.dpoPhone,
    contactUrl: source.dpoContactUrl,
  };
}

/** What applies while a setting is empty, for the settings page; null = nothing, so the chapter has to fill it in */
export function defaultSettings(defaults: PlatformDefaults) {
  return {
    dpoName: defaults.dpoName,
    teamNames: defaults.teamNames,
    privacyPolicyDate: defaults.privacyPolicyDate,
    theme: defaults.theme ?? BUILT_IN.theme,
    districtType: defaults.districtType ?? BUILT_IN.districtType,
    showDistrictNumbers: defaults.showDistrictNumbers ?? BUILT_IN.showDistrictNumbers,
    defaultLanguage: defaults.defaultLanguage ?? BUILT_IN.defaultLanguage,
    // A text in one language says more about the campaign than a general one
    heroTitleDe: defaults.heroTitleDe ?? defaults.heroTitleEn ?? BUILT_IN.heroTitleDe,
    heroTitleEn: defaults.heroTitleEn ?? defaults.heroTitleDe ?? BUILT_IN.heroTitleEn,
    heroTextDe: defaults.heroTextDe ?? defaults.heroTextEn ?? BUILT_IN.heroTextDe,
    heroTextEn: defaults.heroTextEn ?? defaults.heroTextDe ?? BUILT_IN.heroTextEn,
  };
}

type NeedsDefault = (typeof FIELDS_WITHOUT_BUILT_IN_DEFAULT)[number];

/** The settings with defaults filled in: chapter, then platform, then built-in. */
export function resolveSettings(
  settings: ChapterSettingsData & { id: string; hostname: string },
  defaults: PlatformDefaults
): { ok: true; chapter: ChapterInfo } | { ok: false; missing: NeedsDefault[] } {
  const dpo = dpoOf(settings) ?? dpoOf(defaults);
  const teamNames = settings.teamNames ?? defaults.teamNames;
  const privacyPolicyDate = settings.privacyPolicyDate ?? defaults.privacyPolicyDate;
  if (!dpo || !teamNames || !privacyPolicyDate) return { ok: false, missing: missingSettings(settings, defaults) };
  const withDefaults = defaultSettings(defaults);
  return {
    ok: true,
    chapter: {
      id: settings.id,
      hostname: settings.hostname,
      origin: originOf(settings.hostname),
      shortName: settings.shortName,
      fullName: settings.fullName,
      legalName: settings.legalName,
      responsibleBody: settings.responsibleBody,
      subtitle: settings.subtitle,
      senderName: settings.senderName,
      senderAddress: settings.senderAddress,
      smtpProfile: settings.smtpProfile,
      contactEmail: settings.contactEmail,
      websiteUrl: settings.websiteUrl,
      imprintUrl: settings.imprintUrl,
      addressStreet: settings.addressStreet,
      addressPostalCode: settings.addressPostalCode,
      addressCity: settings.addressCity,
      geocodingCity: settings.geocodingCity,
      mapLatitude: settings.mapLatitude,
      mapLongitude: settings.mapLongitude,
      mapZoom: settings.mapZoom,
      supervisoryAuthorityName: settings.supervisoryAuthorityName,
      supervisoryAuthorityStreet: settings.supervisoryAuthorityStreet,
      supervisoryAuthorityPostalCode: settings.supervisoryAuthorityPostalCode,
      supervisoryAuthorityCity: settings.supervisoryAuthorityCity,
      supervisoryAuthorityPhone: settings.supervisoryAuthorityPhone,
      supervisoryAuthorityEmail: settings.supervisoryAuthorityEmail,
      supervisoryAuthorityUrl: settings.supervisoryAuthorityUrl,
      embedDomains: settings.embedDomains,
      dpo,
      teamNames,
      privacyPolicyDate,
      defaultLocale: toLocale(settings.defaultLanguage ?? withDefaults.defaultLanguage) ?? FALLBACK_LOCALE,
      theme: THEME_NAME[settings.theme ?? withDefaults.theme],
      districtType: settings.districtType ?? withDefaults.districtType,
      showDistrictNumbers: settings.showDistrictNumbers ?? withDefaults.showDistrictNumbers,
      hero: {
        de: {
          title: settings.heroTitleDe ?? settings.heroTitleEn ?? withDefaults.heroTitleDe,
          text: settings.heroTextDe ?? settings.heroTextEn ?? withDefaults.heroTextDe,
        },
        en: {
          title: settings.heroTitleEn ?? settings.heroTitleDe ?? withDefaults.heroTitleEn,
          text: settings.heroTextEn ?? settings.heroTextDe ?? withDefaults.heroTextEn,
        },
      },
    },
  };
}

/** Settings that neither the chapter nor the platform has a value for */
export function missingSettings(settings: Pick<ChapterSettingsData, NeedsDefault>, defaults: PlatformDefaults): NeedsDefault[] {
  return FIELDS_WITHOUT_BUILT_IN_DEFAULT.filter((field) => !settings[field] && !defaults[field]);
}

/** Why the app can't run with the stored settings and the defaults; empty if it can */
export function settingsProblems(settings: Pick<ChapterSettingsData, NeedsDefault>, env: Env): string[] {
  const { defaults, problems } = readPlatformDefaults(env);
  // An unreadable variable is reported even if it isn't needed: a typo must not turn into a neutral value unnoticed
  const missing = missingSettings(settings, defaults);
  return [
    ...missing.map((field) => `${SETTING_VARIABLES[field]} is required, because the chapter has no value of its own`),
    ...problems,
  ];
}
