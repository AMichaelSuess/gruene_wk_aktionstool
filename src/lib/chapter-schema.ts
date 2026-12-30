/**
 * Checks the settings of a chapter, as the settings form sends them.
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

/** An empty field is stored as null */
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
    .string({ error: rule("required") })
    .regex(/^20\d\d-(0[1-9]|1[0-2])$/, rule("monthFormat"))
    .transform((value) => new Date(`${value}-01T00:00:00Z`));

const number = (min: number, max: number) =>
  z.number({ error: rule("required") }).min(min, rule("invalid")).max(max, rule("invalid"));

const settingsFields = z.object({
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

  dpoName: line(),
  dpoStreet: line(),
  dpoPostalCode: line(20),
  dpoCity: line(),
  dpoEmail: optional(email()),
  dpoPhone: optional(line(50)),
  dpoContactUrl: optional(webUrl()),

  teamNames: line(),
  theme: z.enum(["BRUTALIST", "EMERALD"]).nullish().transform((value) => value ?? null),
  defaultLanguage: z.enum(["DE", "EN"]).nullish().transform((value) => value ?? null),
  districtType: z.enum(["ELECTORAL_DISTRICT", "CITY_DISTRICT"]).nullish().transform((value) => value ?? null),
  showDistrictNumbers: z.boolean().nullish().transform((value) => value ?? null),
  privacyPolicyDate: month(),

  embedDomains: z.array(embedDomain()).max(20, rule("tooMany")).default([]),
});

/** Volunteers must be able to write to the data protection officer */
const lacksDpoContact = ({ dpoEmail, dpoContactUrl }: { dpoEmail: string | null; dpoContactUrl: string | null }) => dpoEmail === null && dpoContactUrl === null;

/** Not in the form: they follow from the city, see saveSettings() */
export const MAP_SETTINGS = ["mapLatitude", "mapLongitude", "mapZoom"] as const;
type MapSetting = (typeof MAP_SETTINGS)[number];

const formFields = settingsFields.omit({ mapLatitude: true, mapLongitude: true, mapZoom: true });
export const settingsFormSchema = formFields.superRefine((settings, ctx) => {
  if (lacksDpoContact(settings)) ctx.addIssue({ code: "custom", path: ["dpoEmail"], message: rule("emailOrContactUrl") });
});

/** What only a draft may lack; the database checks most of them, too (chapters_complete_check) */
export const REQUIRED_SETTINGS = [
  "shortName", "fullName", "legalName", "responsibleBody", "subtitle", "senderName",
  "contactEmail", "websiteUrl", "imprintUrl",
  "addressStreet", "addressPostalCode", "addressCity", "geocodingCity",
  "mapLatitude", "mapLongitude", "mapZoom",
  "supervisoryAuthorityName", "supervisoryAuthorityStreet", "supervisoryAuthorityPostalCode",
  "supervisoryAuthorityCity", "supervisoryAuthorityPhone", "supervisoryAuthorityEmail", "supervisoryAuthorityUrl",
  "dpoName", "dpoStreet", "dpoPostalCode", "dpoCity",
  "teamNames", "privacyPolicyDate",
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
  .extend(Object.fromEntries(REQUIRED_SETTINGS.filter((field) => !isMapSetting(field)).map((field) => [field, emptyAsNull(settingsFields.shape[field])]))) as unknown as z.ZodType<DraftFormData>;

/** Everything missingSettings() looks at */
export const SETTINGS_TO_CHECK = [...REQUIRED_SETTINGS, "dpoEmail", "dpoContactUrl"] as const;
type Checked = Record<RequiredSetting, unknown> & Parameters<typeof lacksDpoContact>[0];

/** What a stored chapter lacks to be live */
export const missingSettings = (chapter: Checked): (typeof SETTINGS_TO_CHECK)[number][] => [
  ...REQUIRED_SETTINGS.filter((field) => chapter[field] === null),
  ...(lacksDpoContact(chapter) ? (["dpoEmail"] as const) : []),
];

export const isComplete = <T extends Checked>(chapter: T): chapter is T & { [K in RequiredSetting]: NonNullable<T[K]> } =>
  missingSettings(chapter).length === 0;

/** What is stored; null = not given, or DEFAULT_SETTINGS applies (src/lib/chapter-defaults.ts) */
export type ChapterSettingsData = z.output<typeof settingsFields>;
