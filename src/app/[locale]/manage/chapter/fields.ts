import type { DistrictType } from "@prisma/client";
import type { Settings } from "@/lib/api";
import type { Translate } from "@/i18n/messages";
import { LOCALE_NAMES, LOCALES } from "@/i18n/locales";
import { districtWords } from "@/lib/labels";
import { toLanguage } from "@/lib/language";

export type FieldName = keyof Settings["settings"];

export interface Field {
  name: FieldName;
  label: string;
  hint?: string;
  /** Default: one line of text. "lines": a list with one entry per line */
  kind?: "email" | "number" | "text-block" | "lines";
  /** A select; the values are strings, see toForm() and fromForm() in page.tsx */
  options?: { value: string; label: string }[];
  required?: boolean;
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

/** A text that is written in only one language is shown in both */
export const OTHER_LANGUAGE: Partial<Record<FieldName, FieldName>> = {
  heroTitleDe: "heroTitleEn",
  heroTitleEn: "heroTitleDe",
  heroTextDe: "heroTextEn",
  heroTextEn: "heroTextDe",
};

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
      { name: "heroTitleDe", label: t("manage.chapter.labels.heroTitleDe"), hint: t("manage.chapter.hints.heroTitleDe"), wide: true },
      { name: "heroTextDe", label: t("manage.chapter.labels.heroTextDe"), hint: t("manage.chapter.hints.heroTextDe"), kind: "text-block", wide: true },
      { name: "heroTitleEn", label: t("manage.chapter.labels.heroTitleEn"), hint: t("manage.chapter.hints.heroTitleDe"), wide: true },
      { name: "heroTextEn", label: t("manage.chapter.labels.heroTextEn"), hint: t("manage.chapter.hints.heroTextDe"), kind: "text-block", wide: true },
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
      { name: "senderName", label: t("manage.chapter.labels.senderName"), required: true },
      { name: "senderAddress", label: t("manage.chapter.labels.senderAddress"), hint: t("manage.chapter.hints.senderAddress"), kind: "email", optional: true },
      { name: "smtpProfile", label: t("manage.chapter.labels.smtpProfile"), hint: t("manage.chapter.hints.smtpProfile"), optional: true },
      { name: "subtitle", label: t("manage.chapter.labels.subtitle"), hint: t("manage.chapter.hints.subtitle"), required: true },
      { name: "teamNames", label: t("manage.chapter.labels.teamNames"), hint: t("manage.chapter.hints.teamNames"), wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.contact"),
    fields: [
      { name: "legalName", label: t("manage.chapter.labels.legalName"), hint: t("manage.chapter.hints.legalName"), required: true, wide: true },
      { name: "responsibleBody", label: t("manage.chapter.labels.responsibleBody"), hint: t("manage.chapter.hints.responsibleBody"), required: true, wide: true },
      { name: "addressStreet", label: t("manage.chapter.labels.addressStreet"), required: true, wide: true },
      { name: "addressPostalCode", label: t("manage.chapter.labels.addressPostalCode"), required: true },
      { name: "addressCity", label: t("manage.chapter.labels.addressCity"), required: true },
      { name: "contactEmail", label: t("manage.chapter.labels.contactEmail"), kind: "email", required: true },
      { name: "websiteUrl", label: t("manage.chapter.labels.websiteUrl"), required: true },
      { name: "imprintUrl", label: t("manage.chapter.labels.imprintUrl"), hint: t("manage.chapter.hints.imprintUrl"), required: true, wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.map"),
    fields: [
      { name: "districtType", label: t("manage.chapter.labels.districtType"), options: [districtTypeOption(t, "ELECTORAL_DISTRICT"), districtTypeOption(t, "CITY_DISTRICT")] },
      {
        name: "showDistrictNumbers",
        label: t("manage.chapter.labels.showDistrictNumbers"),
        options: [
          { value: "true", label: t("manage.chapter.options.show") },
          { value: "false", label: t("manage.chapter.options.hide") },
        ],
      },
      { name: "geocodingCity", label: t("manage.chapter.labels.geocodingCity"), hint: t("manage.chapter.hints.geocodingCity"), required: true, wide: true },
      { name: "mapLatitude", label: t("manage.chapter.labels.mapLatitude"), hint: t("manage.chapter.hints.mapLatitude"), kind: "number", required: true },
      { name: "mapLongitude", label: t("manage.chapter.labels.mapLongitude"), hint: t("manage.chapter.hints.mapLongitude"), kind: "number", required: true },
      { name: "mapZoom", label: t("manage.chapter.labels.mapZoom"), hint: t("manage.chapter.hints.mapZoom"), kind: "number", required: true },
    ],
  },
  {
    title: t("manage.chapter.sections.dpo"),
    description: t("manage.chapter.sections.dpoHint"),
    fields: [
      { name: "dpoName", label: t("manage.chapter.labels.dpoName"), wide: true },
      { name: "dpoStreet", label: t("manage.chapter.labels.dpoStreet"), optional: true, wide: true },
      { name: "dpoPostalCode", label: t("manage.chapter.labels.dpoPostalCode"), optional: true },
      { name: "dpoCity", label: t("manage.chapter.labels.dpoCity"), optional: true },
      { name: "dpoEmail", label: t("manage.chapter.labels.dpoEmail"), kind: "email", optional: true },
      { name: "dpoPhone", label: t("manage.chapter.labels.dpoPhone"), optional: true },
      { name: "dpoContactUrl", label: t("manage.chapter.labels.dpoContactUrl"), hint: t("manage.chapter.hints.dpoContactUrl"), optional: true, wide: true },
    ],
  },
  {
    title: t("manage.chapter.sections.privacy"),
    fields: [
      { name: "privacyPolicyDate", label: t("manage.chapter.labels.privacyPolicyDate"), hint: t("manage.chapter.hints.privacyPolicyDate"), wide: true },
      { name: "supervisoryAuthorityName", label: t("manage.chapter.labels.supervisoryAuthorityName"), required: true, wide: true },
      { name: "supervisoryAuthorityStreet", label: t("manage.chapter.labels.supervisoryAuthorityStreet"), required: true, wide: true },
      { name: "supervisoryAuthorityPostalCode", label: t("manage.chapter.labels.supervisoryAuthorityPostalCode"), required: true },
      { name: "supervisoryAuthorityCity", label: t("manage.chapter.labels.supervisoryAuthorityCity"), required: true },
      { name: "supervisoryAuthorityPhone", label: t("manage.chapter.labels.supervisoryAuthorityPhone"), required: true },
      { name: "supervisoryAuthorityEmail", label: t("manage.chapter.labels.supervisoryAuthorityEmail"), kind: "email", required: true },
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
];
