/**
 * Turns the stored settings of a chapter into what the app uses. Doesn't touch
 * the database.
 */
import { FALLBACK_LOCALE } from "@/i18n/locales";
import type { ChapterInfo } from "@/lib/chapter";
import type { ChapterSettingsData } from "@/lib/chapter-schema";
import { originOf } from "@/lib/hosts";
import { toLocale } from "@/lib/language";
import type { ThemeName } from "@/lib/theme";

/** What applies while a chapter hasn't chosen: neutral values, right for every chapter. Everything else has to be filled in */
export const DEFAULT_SETTINGS = {
  theme: "BRUTALIST",
  districtType: "ELECTORAL_DISTRICT",
  showDistrictNumbers: true,
  defaultLanguage: "DE",
} as const satisfies Partial<ChapterSettingsData>;

const THEME_NAME: Record<NonNullable<ChapterSettingsData["theme"]>, ThemeName> = {
  BRUTALIST: "brutalist",
  EMERALD: "emerald",
};

export function resolveSettings(settings: ChapterSettingsData & { id: string; hostname: string }): ChapterInfo {
  return {
    id: settings.id,
    hostname: settings.hostname,
    origin: originOf(settings.hostname),
    shortName: settings.shortName,
    fullName: settings.fullName,
    legalName: settings.legalName,
    responsibleBody: settings.responsibleBody,
    subtitle: settings.subtitle,
    senderName: settings.senderName,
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
    dpo: {
      name: settings.dpoName,
      street: settings.dpoStreet,
      postalCode: settings.dpoPostalCode,
      city: settings.dpoCity,
      email: settings.dpoEmail,
      phone: settings.dpoPhone,
      contactUrl: settings.dpoContactUrl,
    },
    teamNames: settings.teamNames,
    privacyPolicyDate: settings.privacyPolicyDate,
    defaultLocale: toLocale(settings.defaultLanguage ?? DEFAULT_SETTINGS.defaultLanguage) ?? FALLBACK_LOCALE,
    theme: THEME_NAME[settings.theme ?? DEFAULT_SETTINGS.theme],
    districtType: settings.districtType ?? DEFAULT_SETTINGS.districtType,
    showDistrictNumbers: settings.showDistrictNumbers ?? DEFAULT_SETTINGS.showDistrictNumbers,
  };
}
