/**
 * Checks the settings of a chapter: the import of the environment variables
 * (src/lib/chapter-import.ts) and the settings form use the same rules.
 *
 * The values end up in links, email HTML, HTTP headers and the Content Security
 * Policy, so the format of URLs and domains is a security check, too.
 */
import { z } from "zod";
import { rule } from "@/lib/api-errors";

const NO_CONTROL_CHARACTERS = /^[^\p{Cc}]*$/u;

const line = (max = 200) =>
  z
    .string({ error: rule("required") })
    .trim()
    .min(1, rule("required"))
    .max(max, rule("tooLong"))
    .regex(NO_CONTROL_CHARACTERS, rule("lineBreaks"));

/** An empty field is stored as null: the platform default applies */
const optional = <T extends z.ZodType<string, string>>(schema: T) =>
  z.preprocess((value) => (typeof value === "string" && !value.trim() ? null : value), schema.nullish()).transform((value) => value ?? null);

const email = () => line(254).pipe(z.string().email(rule("invalidEmail")));

/** Used as a link, so no other scheme than http(s): "javascript:" would run code */
const webUrl = () =>
  line(500).refine((value) => /^https?:\/\/[^\s"'<>\\]+$/i.test(value) && URL.canParse(value), rule("invalidUrl"));

/** Shown as text and sent as a header to the geocoding service, so ASCII only; the scheme may be missing */
const website = () => line(200).regex(/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/[\x21-\x7e]*)?$/i, rule("invalidUrl"));

/** Becomes part of the CSP header: an origin and nothing else. http only for local tests */
const embedDomain = () =>
  z
    .string()
    .trim()
    .max(200, rule("tooLong"))
    .transform((value) => value.replace(/\/$/, ""))
    .pipe(
      z.string().regex(/^(https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+|http:\/\/localhost)(:\d+)?$/i, rule("invalidEmbedDomain"))
    );

/** "2026-10" becomes the first day of that month */
const month = () =>
  z
    .string()
    .regex(/^20\d\d-(0[1-9]|1[0-2])$/, rule("monthFormat"))
    .transform((value) => new Date(`${value}-01T00:00:00Z`));

const number = (min: number, max: number) =>
  z.number({ error: rule("required") }).min(min, rule("invalid")).max(max, rule("invalid"));

const DPO_FIELDS = ["dpoName", "dpoStreet", "dpoPostalCode", "dpoCity", "dpoEmail", "dpoPhone", "dpoContactUrl"] as const;
const DPO_ADDRESS = ["dpoName", "dpoStreet", "dpoPostalCode", "dpoCity"] as const;

export const settingsFields = z.object({
  shortName: line(80),
  fullName: line(),
  legalName: line(),
  responsibleBody: line(),
  subtitle: line(),
  senderName: line(),
  contactEmail: email(),
  websiteUrl: website(),
  imprintUrl: webUrl(),

  addressStreet: line(),
  addressPostalCode: line(20),
  addressCity: line(),
  geocodingCity: line(),
  mapLatitude: number(-90, 90),
  mapLongitude: number(-180, 180),
  mapZoom: number(1, 19).int(rule("invalid")),

  supervisoryAuthorityName: line(),
  supervisoryAuthorityStreet: line(),
  supervisoryAuthorityPostalCode: line(20),
  supervisoryAuthorityCity: line(),
  supervisoryAuthorityPhone: line(50),
  supervisoryAuthorityEmail: email(),
  supervisoryAuthorityUrl: webUrl(),

  dpoName: optional(line()),
  dpoStreet: optional(line()),
  dpoPostalCode: optional(line(20)),
  dpoCity: optional(line()),
  dpoEmail: optional(email()),
  dpoPhone: optional(line(50)),
  dpoContactUrl: optional(webUrl()),

  teamNames: optional(line()),
  theme: z.enum(["BRUTALIST", "EMERALD"]).nullish().transform((value) => value ?? null),
  defaultLanguage: z.enum(["DE", "EN"]).nullish().transform((value) => value ?? null),
  districtType: z.enum(["ELECTORAL_DISTRICT", "CITY_DISTRICT"]).nullish().transform((value) => value ?? null),
  showDistrictNumbers: z.boolean().nullish().transform((value) => value ?? null),
  privacyPolicyDate: month().nullish().transform((value) => value ?? null),

  embedDomains: z.array(embedDomain()).max(20, rule("tooMany")).default([]),
});

type DpoValues = Record<(typeof DPO_FIELDS)[number], string | null>;

/** The data protection officer is one block, so details of two people never mix */
function checkDpo(settings: DpoValues, ctx: z.RefinementCtx) {
  if (DPO_FIELDS.every((field) => settings[field] === null)) return;
  for (const field of DPO_ADDRESS) {
    if (settings[field] === null) ctx.addIssue({ code: "custom", path: [field], message: rule("required") });
  }
  if (settings.dpoEmail === null && settings.dpoContactUrl === null) {
    ctx.addIssue({ code: "custom", path: ["dpoEmail"], message: rule("emailOrContactUrl") });
  }
}

/** All settings, as the import reads them from the variables */
export const chapterSettingsSchema = settingsFields.superRefine(checkDpo);

/** Not in the form: they follow from the city, see saveSettings() */
export const MAP_SETTINGS = ["mapLatitude", "mapLongitude", "mapZoom"] as const;
type MapSetting = (typeof MAP_SETTINGS)[number];

const formFields = settingsFields.omit({ mapLatitude: true, mapLongitude: true, mapZoom: true });
export const settingsFormSchema = formFields.superRefine(checkDpo);

/** The settings a chapter may leave empty, because the platform has a default */
export const platformDefaultsSchema = settingsFields
  .pick({
    dpoName: true,
    dpoStreet: true,
    dpoPostalCode: true,
    dpoCity: true,
    dpoEmail: true,
    dpoPhone: true,
    dpoContactUrl: true,
    teamNames: true,
    theme: true,
    defaultLanguage: true,
    districtType: true,
    showDistrictNumbers: true,
    privacyPolicyDate: true,
  })
  .superRefine(checkDpo);

/** What only a draft may lack; the database checks the same (chapters_complete_check) */
export const REQUIRED_SETTINGS = [
  "shortName", "fullName", "legalName", "responsibleBody", "subtitle", "senderName",
  "contactEmail", "websiteUrl", "imprintUrl",
  "addressStreet", "addressPostalCode", "addressCity", "geocodingCity",
  "mapLatitude", "mapLongitude", "mapZoom",
  "supervisoryAuthorityName", "supervisoryAuthorityStreet", "supervisoryAuthorityPostalCode",
  "supervisoryAuthorityCity", "supervisoryAuthorityPhone", "supervisoryAuthorityEmail", "supervisoryAuthorityUrl",
] as const satisfies (keyof z.output<typeof settingsFields>)[];
type RequiredSetting = (typeof REQUIRED_SETTINGS)[number];

export const isMapSetting = (field: string): field is MapSetting => MAP_SETTINGS.some((name) => name === field);

/** The settings of a chapter that is being set up: required ones may still be missing */
export type DraftSettingsData = { [K in keyof ChapterSettingsData]: K extends RequiredSetting ? ChapterSettingsData[K] | null : ChapterSettingsData[K] };

/** What the form saves */
export type DraftFormData = Omit<DraftSettingsData, MapSetting>;

const emptyAsNull = (schema: z.ZodType) =>
  z.preprocess((value) => (typeof value === "string" && !value.trim() ? null : value), schema.nullish()).transform((value) => value ?? null);

/** For a draft: what is filled in has to be right, what is missing may follow later */
export const draftFormSchema = formFields
  .extend(Object.fromEntries(REQUIRED_SETTINGS.filter((field) => !isMapSetting(field)).map((field) => [field, emptyAsNull(settingsFields.shape[field])])))
  .superRefine((settings, ctx) => checkDpo(settings as DpoValues, ctx)) as unknown as z.ZodType<DraftFormData>;

/** Whether a stored chapter has all of them */
export const isComplete = <T extends Record<RequiredSetting, unknown>>(
  chapter: T
): chapter is T & { [K in RequiredSetting]: NonNullable<T[K]> } => REQUIRED_SETTINGS.every((field) => chapter[field] !== null);

export type PlatformDefaults = z.output<typeof platformDefaultsSchema>;

/** What the form sends and the import builds from the variables */
export type ChapterSettingsInput = z.input<typeof chapterSettingsSchema>;
/** What is stored; null = the platform default applies */
export type ChapterSettingsData = z.output<typeof chapterSettingsSchema>;
