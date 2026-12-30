/**
 * The settings of a chapter as the app uses them: every empty value is already
 * replaced by its default. Shared by server and browser, so this module imports
 * nothing from the server; src/lib/chapter-settings.ts reads the database.
 */
import type { DistrictType } from "@prisma/client";
import type { Locale } from "@/i18n/locales";
import type { ChapterSettingsData, REQUIRED_SETTINGS } from "@/lib/chapter-schema";
import type { ThemeName } from "@/lib/theme";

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

export interface ChapterInfo extends Pick<ChapterSettingsData, (typeof REQUIRED_SETTINGS)[number] | "embedDomains">, DistrictStyle {
  id: string;
  /** Primary domain, with the port if it isn't the default one */
  hostname: string;
  /** Base of every link: "https://…", without a slash at the end */
  origin: string;
  dpo: DataProtectionOfficer;
  teamNames: string;
  theme: ThemeName;
  /** For everyone whose language is not known */
  defaultLocale: Locale;
  /** First day of the month */
  privacyPolicyDate: Date;
  /** Closed: only what src/proxy.ts still allows at its address, e.g. the links to unsubscribe */
  archived?: boolean;
}

/** What the browser needs. The root layout hands it to every page, so nothing internal belongs here */
export interface PublicChapterInfo
  extends Pick<
    ChapterInfo,
    "shortName" | "fullName" | "theme" | "mapLatitude" | "mapLongitude" | "mapZoom" | keyof DistrictStyle
  > {
  mapTileUrl: string;
  mapAttribution: string;
}
