import type { DistrictType } from "@prisma/client";
import type { Settings } from "@/lib/api";
import type { Translate } from "@/i18n/messages";
import { LOCALE_NAMES, LOCALES } from "@/i18n/locales";
import { districtWords } from "@/lib/labels";
import { toLanguage } from "@/lib/language";

export type FieldName = keyof Settings["settings"] | "districts" | "mainAddress" | "otherAddresses";

export interface Field {
  name: FieldName;
  label: string;
  hint?: string;
  /** Default: one line of text. "lines": a list with one entry per line */
  kind?: "email" | "lines";
  /** A select; the values are strings, see toForm() and fromForm() in SettingsForm.tsx */
  options?: { value: string; label: string }[];
  /** "dpo": as soon as the chapter names its own data protection officer, or if there is no default for it */
  required?: boolean | "dpo";
  /** May stay empty, although there is no default for it */
  optional?: boolean;
  /** The whole width of the card */
  wide?: boolean;
}

interface Section {
  title: string;
  description?: string;
  fields: Field[];
}

function districtTypeOption(t: Translate, districtType: DistrictType) {
  const { singular, plural } = districtWords(t, { districtType });
  return { value: districtType, label: `${singular} / ${plural}` };
}

export const settingsSections = (t: Translate): Section[] => [
  {
    title: t("manage.chapter.sections.nameAndDesign"),
    fields: [
      { name: "fullName", label: t("manage.chapter.labels.fullName"), hint: t("manage.chapter.hints.fullName"), required: true, wide: true },
      { name: "shortName", label: t("manage.chapter.labels.shortName"), hint: t("manage.chapter.hints.shortName"), required: true },
      {
        name: "theme",
        label: t("manage.chapter.labels.theme"),
        hint: t("manage.chapter.hints.theme"),
        options: [
          { value: "BRUTALIST", label: t("manage.chapter.options.designGreen") },
          { value: "EMERALD", label: t("manage.chapter.options.designLeipzig") },
        ],
      },
      {
        name: "defaultLanguage",
        label: t("manage.chapter.labels.defaultLanguage"),
        hint: t("manage.chapter.hints.defaultLanguage"),
        options: LOCALES.map((locale) => ({ value: toLanguage(locale), label: LOCALE_NAMES[locale] })),
        wide: true,
      },
    ],
  },
  {
    title: t("manage.chapter.sections.emails"),
    fields: [
      { name: "senderName", label: t("manage.chapter.labels.senderName"), hint: t("manage.chapter.hints.senderName"), required: true },
      { name: "subtitle", label: t("manage.chapter.labels.subtitle"), hint: t("manage.chapter.hints.subtitle"), required: true },
      { name: "teamNames", label: t("manage.chapter.labels.teamNames"), hint: t("manage.chapter.hints.teamNames"), wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.contact"),
    fields: [
      { name: "legalName", label: t("manage.chapter.labels.legalName"), hint: t("manage.chapter.hints.legalName"), required: true, wide: true },
      { name: "responsibleBody", label: t("manage.chapter.labels.responsibleBody"), hint: t("manage.chapter.hints.responsibleBody"), required: true, wide: true },
      { name: "addressStreet", label: t("manage.chapter.labels.addressStreet"), hint: t("manage.chapter.hints.addressStreet"), required: true, wide: true },
      { name: "addressPostalCode", label: t("manage.chapter.labels.addressPostalCode"), hint: t("manage.chapter.hints.addressPostalCode"), required: true },
      { name: "addressCity", label: t("manage.chapter.labels.addressCity"), hint: t("manage.chapter.hints.addressCity"), required: true },
      { name: "contactEmail", label: t("manage.chapter.labels.contactEmail"), hint: t("manage.chapter.hints.contactEmail"), kind: "email", required: true },
      { name: "websiteUrl", label: t("manage.chapter.labels.websiteUrl"), hint: t("manage.chapter.hints.websiteUrl"), required: true },
      { name: "imprintUrl", label: t("manage.chapter.labels.imprintUrl"), hint: t("manage.chapter.hints.imprintUrl"), required: true, wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.map"),
    fields: [
      { name: "geocodingCity", label: t("manage.chapter.labels.geocodingCity"), hint: t("manage.chapter.hints.geocodingCity"), required: true, wide: true },
      { name: "districtType", label: t("manage.chapter.labels.districtType"), hint: t("manage.chapter.hints.districtType"), options: [districtTypeOption(t, "ELECTORAL_DISTRICT"), districtTypeOption(t, "CITY_DISTRICT")] },
      {
        name: "showDistrictNumbers",
        label: t("manage.chapter.labels.showDistrictNumbers"), hint: t("manage.chapter.hints.showDistrictNumbers"),
        options: [
          { value: "true", label: t("manage.chapter.options.show") },
          { value: "false", label: t("manage.chapter.options.hide") },
        ],
      },
      { name: "districts", label: t("manage.chapter.labels.districts"), hint: t("manage.chapter.hints.districts"), kind: "lines", required: true, wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.dpo"),
    description: t("manage.chapter.sections.dpoHint"),
    fields: [
      { name: "dpoName", label: t("manage.chapter.labels.dpoName"), hint: t("manage.chapter.hints.dpoName"), required: "dpo", wide: true },
      { name: "dpoStreet", label: t("manage.chapter.labels.dpoStreet"), hint: t("manage.chapter.hints.dpoStreet"), required: "dpo", wide: true },
      { name: "dpoPostalCode", label: t("manage.chapter.labels.dpoPostalCode"), hint: t("manage.chapter.hints.dpoPostalCode"), required: "dpo" },
      { name: "dpoCity", label: t("manage.chapter.labels.dpoCity"), hint: t("manage.chapter.hints.dpoCity"), required: "dpo" },
      { name: "dpoEmail", label: t("manage.chapter.labels.dpoEmail"), hint: t("manage.chapter.hints.dpoEmail"), kind: "email", optional: true },
      { name: "dpoPhone", label: t("manage.chapter.labels.dpoPhone"), hint: t("manage.chapter.hints.dpoPhone"), optional: true },
      { name: "dpoContactUrl", label: t("manage.chapter.labels.dpoContactUrl"), hint: t("manage.chapter.hints.dpoContactUrl"), optional: true, wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.privacy"),
    fields: [
      { name: "privacyPolicyDate", label: t("manage.chapter.labels.privacyPolicyDate"), hint: t("manage.chapter.hints.privacyPolicyDate"), wide: true },
      { name: "supervisoryAuthorityName", label: t("manage.chapter.labels.supervisoryAuthorityName"), hint: t("manage.chapter.hints.supervisoryAuthorityName"), required: true, wide: true },
      { name: "supervisoryAuthorityStreet", label: t("manage.chapter.labels.supervisoryAuthorityStreet"), hint: t("manage.chapter.hints.supervisoryAuthorityStreet"), required: true, wide: true },
      { name: "supervisoryAuthorityPostalCode", label: t("manage.chapter.labels.supervisoryAuthorityPostalCode"), hint: t("manage.chapter.hints.supervisoryAuthorityPostalCode"), required: true },
      { name: "supervisoryAuthorityCity", label: t("manage.chapter.labels.supervisoryAuthorityCity"), hint: t("manage.chapter.hints.supervisoryAuthorityCity"), required: true },
      { name: "supervisoryAuthorityPhone", label: t("manage.chapter.labels.supervisoryAuthorityPhone"), hint: t("manage.chapter.hints.supervisoryAuthorityPhone"), required: true },
      { name: "supervisoryAuthorityEmail", label: t("manage.chapter.labels.supervisoryAuthorityEmail"), hint: t("manage.chapter.hints.supervisoryAuthorityEmail"), kind: "email", required: true },
      { name: "supervisoryAuthorityUrl", label: t("manage.chapter.labels.supervisoryAuthorityUrl"), hint: t("manage.chapter.hints.supervisoryAuthorityUrl"), required: true, wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.embed"),
    description: t("manage.chapter.sections.embedHint"),
    fields: [
      { name: "embedDomains", label: t("manage.chapter.labels.embedDomains"), hint: t("manage.chapter.hints.embedDomains"), kind: "lines", optional: true, wide: true },
    ],
  },
  {
    title: t("manage.platform.domains.title"),
    description: t("manage.platform.domains.hint"),
    fields: [
      { name: "mainAddress", label: t("manage.chapter.labels.mainAddress"), hint: t("manage.chapter.hints.mainAddress"), required: true, wide: true },
      { name: "otherAddresses", label: t("manage.chapter.labels.otherAddresses"), hint: t("manage.chapter.hints.otherAddresses"), kind: "lines", optional: true, wide: true },
    ],
  },
];
