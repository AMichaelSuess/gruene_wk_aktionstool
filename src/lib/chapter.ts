/**
 * The settings of a chapter as the app uses them: every empty value is already
 * replaced by its default. Shared by server and browser, so this module imports
 * nothing from the server; src/lib/chapter-settings.ts reads the database.
 */
import type { DistrictType } from "@prisma/client";
import type { Locale } from "@/i18n/locales";
import type { ChapterSettingsData } from "@/lib/chapter-schema";
import type { ThemeName } from "@/lib/theme";

type RequiredField =
  | "shortName" | "fullName" | "legalName" | "responsibleBody" | "subtitle" | "senderName"
  | "contactEmail" | "websiteUrl" | "imprintUrl"
  | "addressStreet" | "addressPostalCode" | "addressCity" | "geocodingCity"
  | "mapLatitude" | "mapLongitude" | "mapZoom"
  | "supervisoryAuthorityName" | "supervisoryAuthorityStreet" | "supervisoryAuthorityPostalCode"
  | "supervisoryAuthorityCity" | "supervisoryAuthorityPhone" | "supervisoryAuthorityEmail" | "supervisoryAuthorityUrl"
  | "embedDomains";

export interface DataProtectionOfficer {
  name: string;
  street: string;
  postalCode: string;
  city: string;
  email: string | null;
  phone: string | null;
  contactUrl: string | null;
}

/** What decides how districts are named and written, see src/lib/labels.ts */
export interface DistrictStyle {
  districtType: DistrictType;
  showDistrictNumbers: boolean;
}

export interface HeroTexts {
  title: string;
  text: string;
}

export interface ChapterInfo extends Pick<ChapterSettingsData, RequiredField>, DistrictStyle {
  dpo: DataProtectionOfficer;
  teamNames: string;
  theme: ThemeName;
  /** For everyone whose language is not known */
  defaultLocale: Locale;
  /** In every language: if the chapter wrote only one, it is shown in all */
  hero: Record<Locale, HeroTexts>;
  /** First day of the month */
  privacyPolicyDate: Date;
}

/** What the browser needs. The root layout hands it to every page, so nothing internal belongs here */
export interface PublicChapterInfo
  extends Pick<
    ChapterInfo,
    "shortName" | "fullName" | "theme" | "mapLatitude" | "mapLongitude" | "mapZoom" | keyof DistrictStyle
  > {
  /** In the language of the page */
  hero: HeroTexts;
  mapTileUrl: string;
  mapAttribution: string;
}
