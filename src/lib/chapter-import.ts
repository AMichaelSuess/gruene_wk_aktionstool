/**
 * Fills in the first chapter from the environment variables that held its
 * settings before, on the first start: the migrations create it as an empty
 * draft. Settings that exist are never touched: from then on, the database counts.
 *
 * Variables are read by a computed name on purpose. Next.js replaces a literal
 * `process.env.NEXT_PUBLIC_…` with the value from the build, also in server code.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { issueMessage, type ValidationIssue } from "@/lib/api-errors";
import { toIssues } from "@/lib/api-response";
import {
  chapterSettingsSchema,
  platformDefaultsSchema,
  settingsFields,
  type ChapterSettingsData,
  type ChapterSettingsInput,
  type PlatformDefaults,
} from "@/lib/chapter-schema";
import { normalizeHost, originOf } from "@/lib/hosts";
import { GERMAN_DISTRICT_WORDS as DISTRICT_WORDS } from "@/lib/district-match";

/** Fixed, so that every start and later migrations find the same chapter. All others get a random ID */
export const FIRST_CHAPTER_ID = "0197a000-0000-7000-8000-000000000001";

export type Env = Record<string, string | undefined>;
type Field = keyof ChapterSettingsInput;

/** The variable each setting comes from. One variable can hold two settings (the map center) */
export const SETTING_VARIABLES: Partial<Record<Field, string>> = {
  shortName: "NEXT_PUBLIC_ORG_SHORT_NAME",
  fullName: "NEXT_PUBLIC_ORG_FULL_NAME",
  legalName: "ORG_LEGAL_NAME",
  responsibleBody: "ORG_RESPONSIBLE",
  subtitle: "ORG_SUBTITLE",
  senderName: "EMAIL_FROM_NAME",
  contactEmail: "CONTACT_EMAIL",
  websiteUrl: "WEBSITE_URL",
  imprintUrl: "IMPRINT_URL",
  addressStreet: "ADDRESS_STREET",
  addressPostalCode: "ADDRESS_POSTAL_CODE",
  addressCity: "ADDRESS_CITY",
  geocodingCity: "GEOCODING_CITY",
  mapLatitude: "NEXT_PUBLIC_MAP_CENTER",
  mapLongitude: "NEXT_PUBLIC_MAP_CENTER",
  mapZoom: "NEXT_PUBLIC_MAP_ZOOM",
  supervisoryAuthorityName: "SUPERVISORY_AUTHORITY_NAME",
  supervisoryAuthorityStreet: "SUPERVISORY_AUTHORITY_STREET",
  supervisoryAuthorityPostalCode: "SUPERVISORY_AUTHORITY_POSTAL_CODE",
  supervisoryAuthorityCity: "SUPERVISORY_AUTHORITY_CITY",
  supervisoryAuthorityPhone: "SUPERVISORY_AUTHORITY_PHONE",
  supervisoryAuthorityEmail: "SUPERVISORY_AUTHORITY_EMAIL",
  supervisoryAuthorityUrl: "SUPERVISORY_AUTHORITY_URL",
  dpoName: "DPO_NAME",
  dpoStreet: "DPO_STREET",
  dpoPostalCode: "DPO_POSTAL_CODE",
  dpoCity: "DPO_CITY",
  dpoEmail: "DPO_EMAIL",
  dpoPhone: "DPO_PHONE",
  dpoContactUrl: "DPO_CONTACT_URL",
  teamNames: "ORG_TEAM_NAMES",
  theme: "NEXT_PUBLIC_THEME",
  heroTitleDe: "NEXT_PUBLIC_HERO_TITLE",
  heroTextDe: "NEXT_PUBLIC_HERO_TEXT",
  districtType: "NEXT_PUBLIC_DISTRICT_LABEL",
  showDistrictNumbers: "NEXT_PUBLIC_DISTRICT_NUMBERS",
  privacyPolicyDate: "PRIVACY_POLICY_DATE",
  embedDomains: "ALLOWED_EMBED_DOMAIN",
};

/**
 * Names from before the rename to English (December 2026), read while the new
 * one is missing. They can go once the production instance has imported them.
 */
const FORMER_NAMES: Record<string, string> = {
  NEXT_PUBLIC_DISTRICT_LABEL: "NEXT_PUBLIC_WAHLKREIS_LABEL",
  NEXT_PUBLIC_DISTRICT_LABEL_PLURAL: "NEXT_PUBLIC_WAHLKREIS_LABEL_PLURAL",
  NEXT_PUBLIC_DISTRICT_LABEL_SHORT: "NEXT_PUBLIC_WAHLKREIS_LABEL_SHORT",
  NEXT_PUBLIC_DISTRICT_NUMBERS: "NEXT_PUBLIC_WAHLKREIS_NUMMERN",
  IMPRINT_URL: "IMPRESSUM_URL",
  PRIVACY_POLICY_DATE: "DATENSCHUTZ_STAND",
  DPO_NAME: "DSB_NAME",
  DPO_STREET: "DSB_STREET",
  DPO_POSTAL_CODE: "DSB_POSTAL_CODE",
  DPO_CITY: "DSB_CITY",
  DPO_EMAIL: "DSB_EMAIL",
  DPO_PHONE: "DSB_PHONE",
  DPO_CONTACT_URL: "DSB_CONTACT_URL",
  SUPERVISORY_AUTHORITY_NAME: "AUFSICHT_NAME",
  SUPERVISORY_AUTHORITY_STREET: "AUFSICHT_STREET",
  SUPERVISORY_AUTHORITY_POSTAL_CODE: "AUFSICHT_POSTAL_CODE",
  SUPERVISORY_AUTHORITY_CITY: "AUFSICHT_CITY",
  SUPERVISORY_AUTHORITY_PHONE: "AUFSICHT_PHONE",
  SUPERVISORY_AUTHORITY_EMAIL: "AUFSICHT_EMAIL",
  SUPERVISORY_AUTHORITY_URL: "AUFSICHT_URL",
};

const MONTHS = [
  "januar", "februar", "märz", "april", "mai", "juni",
  "juli", "august", "september", "oktober", "november", "dezember",
];

/** A value the reader of a variable can't make sense of, with what is allowed */
class UnreadableValue extends Error {}

/** "Oktober 2026" or "2026-10" → "2026-10" */
function readMonth(value: string): string {
  if (/^20\d\d-(0[1-9]|1[0-2])$/.test(value)) return value;
  const [, name, year] = /^(\p{L}+)\s+(20\d\d)$/u.exec(value.normalize("NFC")) ?? [];
  const index = name ? MONTHS.indexOf(name.toLowerCase()) : -1;
  if (index < 0) throw new UnreadableValue('must be a month and year like "Oktober 2026" or "2026-10"');
  return `${year}-${String(index + 1).padStart(2, "0")}`;
}

function readTheme(value: string): "BRUTALIST" | "EMERALD" {
  const name = value.toUpperCase();
  if (name !== "BRUTALIST" && name !== "EMERALD") throw new UnreadableValue('must be "brutalist" or "emerald"');
  return name;
}

function readBoolean(value: string): boolean {
  const text = value.toLowerCase();
  if (["true", "1", "ja", "yes", "on"].includes(text)) return true;
  if (["false", "0", "nein", "no", "off"].includes(text)) return false;
  throw new UnreadableValue('must be "true" or "false"');
}

function readNumber(value: string): number {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new UnreadableValue("must be a number");
  return number;
}

function readMapCenter(value: string): [number, number] {
  const parts = value.split(",").map((part) => (part.trim() ? Number(part) : NaN));
  if (parts.length !== 2 || !parts.every(Number.isFinite)) {
    throw new UnreadableValue('must be "latitude,longitude", e.g. "51.3397,12.3731"');
  }
  return [parts[0], parts[1]];
}

type DistrictTypeName = keyof typeof DISTRICT_WORDS;

/** All labels that are set must be the words of one type: the app shows those from now on */
function readDistrictType(set: { singular?: string; plural?: string; short?: string }): DistrictTypeName | null {
  if (!set.singular && !set.plural && !set.short) return null;
  const types = Object.keys(DISTRICT_WORDS) as DistrictTypeName[];
  const matching = types.find((type) => {
    const words = DISTRICT_WORDS[type];
    // A custom plural or short form without a singular changed the default label "Wahlkreis"
    return (
      (set.singular ?? DISTRICT_WORDS.ELECTORAL_DISTRICT.singular) === words.singular &&
      (set.plural ?? words.plural) === words.plural &&
      (set.short ?? words.short) === words.short
    );
  });
  if (matching) return matching;
  const allowed = types.map((type) => {
    const { singular, plural, short } = DISTRICT_WORDS[type];
    return `"${singular}" / "${plural}" / "${short}"`;
  });
  throw new UnreadableValue(`(with _PLURAL and _SHORT) must be ${allowed.join(" or ")}; any other label needs a new district type in the code`);
}

export type ReadResult =
  | { ok: true; settings: ChapterSettingsData }
  /** One line per problem, naming the variable but never its value */
  | { ok: false; problems: string[] };

/**
 * The values of the variables, not yet checked by a schema, and what could not
 * be read. `nameOf` says under which name a variable is set.
 */
function parseVariables(env: Env, nameOf: (name: string) => string) {
  const unreadable = new Map<string, string>();
  const text = (name: string) => env[nameOf(name)]?.trim() || undefined;

  function attempt<T>(name: string, parse: () => T): T | undefined {
    try {
      return parse();
    } catch (error) {
      if (!(error instanceof UnreadableValue)) throw error;
      unreadable.set(name, `${nameOf(name)} ${error.message}`);
      return undefined;
    }
  }

  function read<T>(name: string, parse: (value: string) => T): T | undefined {
    const value = text(name);
    return value === undefined ? undefined : attempt(name, () => parse(value));
  }

  const center = read("NEXT_PUBLIC_MAP_CENTER", readMapCenter);
  const values: Partial<Record<Field, unknown>> = {};
  for (const [field, name] of Object.entries(SETTING_VARIABLES) as [Field, string][]) values[field] = text(name);
  Object.assign(values, {
    geocodingCity: text("GEOCODING_CITY") ?? text("ADDRESS_CITY"),
    mapLatitude: center?.[0],
    mapLongitude: center?.[1],
    mapZoom: read("NEXT_PUBLIC_MAP_ZOOM", readNumber),
    theme: read("NEXT_PUBLIC_THEME", readTheme),
    districtType: attempt("NEXT_PUBLIC_DISTRICT_LABEL", () =>
      readDistrictType({
        singular: text("NEXT_PUBLIC_DISTRICT_LABEL"),
        plural: text("NEXT_PUBLIC_DISTRICT_LABEL_PLURAL"),
        short: text("NEXT_PUBLIC_DISTRICT_LABEL_SHORT"),
      })
    ),
    showDistrictNumbers: read("NEXT_PUBLIC_DISTRICT_NUMBERS", readBoolean),
    privacyPolicyDate: read("PRIVACY_POLICY_DATE", readMonth),
    embedDomains: text("ALLOWED_EMBED_DOMAIN")?.split(/[\s,]+/).filter(Boolean),
  } satisfies Partial<Record<Field, unknown>>);
  return { values, unreadable };
}

/** One line per variable with a problem; `unreadable` says it better than the schema */
function describeProblems(issues: ValidationIssue[], unreadable: Map<string, string>, nameOf: (name: string) => string) {
  const problems = new Map(unreadable);
  for (const issue of issues) {
    const name = SETTING_VARIABLES[issue.field.split(".")[0] as Field] ?? issue.field;
    if (!problems.has(name)) problems.set(name, issueMessage({ ...issue, field: nameOf(name) }).replace(": ", " "));
  }
  return [...problems.values()];
}

/** The name that is set: the current one, or the former one while the current one is missing */
const nameIn = (env: Env) => (name: string) =>
  !env[name]?.trim() && FORMER_NAMES[name] && env[FORMER_NAMES[name]]?.trim() ? FORMER_NAMES[name] : name;

/** The settings the variables describe, or everything that is wrong with them */
export function readChapterVariables(env: Env): ReadResult {
  const nameOf = nameIn(env);
  const { values, unreadable } = parseVariables(env, nameOf);

  const parsed = chapterSettingsSchema.safeParse(values);
  const issues = parsed.success ? [] : toIssues(parsed.error);
  // Without these, legal texts and emails would name nobody or someone else
  for (const field of FIELDS_WITHOUT_BUILT_IN_DEFAULT) {
    const missing =
      field === "dpoName"
        ? (Object.keys(values) as Field[]).every((name) => !name.startsWith("dpo") || values[name] === undefined)
        : values[field] === undefined;
    if (missing) issues.push({ field, rule: "required" });
  }

  const problems = describeProblems(issues, unreadable, nameOf);
  return problems.length > 0 || !parsed.success ? { ok: false, problems } : { ok: true, settings: parsed.data };
}

/** A chapter that leaves these empty needs a platform default; dpoName stands for the whole block */
export const FIELDS_WITHOUT_BUILT_IN_DEFAULT = ["dpoName", "teamNames", "privacyPolicyDate"] as const;

/**
 * The platform defaults: the same variables, for the settings a chapter may
 * leave empty. Only under their current names.
 */
export function readPlatformDefaults(env: Env): { defaults: PlatformDefaults; problems: string[] } {
  const { values, unreadable } = parseVariables(env, (name) => name);
  const parsed = platformDefaultsSchema.safeParse(values);
  if (parsed.success) {
    // Required settings are never a default, so problems with them don't matter here
    const fields = new Set(Object.keys(parsed.data).map((field) => SETTING_VARIABLES[field as Field]));
    return { defaults: parsed.data, problems: [...unreadable].filter(([name]) => fields.has(name)).map(([, text]) => text) };
  }
  return { defaults: platformDefaultsSchema.parse({}), problems: describeProblems(toIssues(parsed.error), unreadable, (name) => name) };
}

/** Two settings are the same if this is: dates and lists are objects */
export const comparable = (value: unknown) => (value instanceof Date ? value.toISOString() : JSON.stringify(value));

/** Variables that say something else than the stored settings, which count. Someone may expect them to have an effect */
export function differingVariables(env: Env, stored: ChapterSettingsData): string[] {
  const nameOf = nameIn(env);
  const { values, unreadable } = parseVariables(env, nameOf);
  const names = new Set([...unreadable.keys()].map(nameOf));
  for (const [field, name] of Object.entries(SETTING_VARIABLES) as [Field, string][]) {
    // Without a stored value, the variable is the default and does have an effect
    if (values[field] === undefined || stored[field] === null || !env[nameOf(name)]?.trim()) continue;
    const parsed = settingsFields.shape[field].safeParse(values[field]);
    if (!parsed.success || comparable(parsed.data) !== comparable(stored[field])) names.add(nameOf(name));
  }
  return [...names];
}

/** Variables that fill a setting the chapter left empty */
export function defaultedVariables(env: Env, stored: ChapterSettingsData): string[] {
  const { defaults } = readPlatformDefaults(env);
  return (Object.keys(defaults) as (keyof PlatformDefaults)[]).flatMap((field) => {
    const name = SETTING_VARIABLES[field];
    // The officer's details are one block, see resolveSettings()
    const ownValue = field.startsWith("dpo") ? stored.dpoName : stored[field];
    return name && ownValue === null && defaults[field] !== null ? [name] : [];
  });
}

/** The first address of the first chapter, from NEXTAUTH_URL; later ones are only in the database */
export function readFirstHostname(env: Env): { hostname: string } | { problem: string } {
  const url = env.NEXTAUTH_URL?.trim();
  if (!url) return { problem: "NEXTAUTH_URL is missing (the address of the first chapter)" };
  const hostname = URL.canParse(url) ? normalizeHost(new URL(url).host) : null;
  if (!hostname) return { problem: "NEXTAUTH_URL is not a valid URL" };
  // Links would lead to https, where nothing answers
  if (new URL(url).origin !== originOf(hostname)) return { problem: "NEXTAUTH_URL must start with https:// (http:// only for localhost)" };
  return { hostname };
}

/** Registers it, if the chapter has no address yet. Two containers at once do no harm: the hostname is unique */
export async function importFirstHostname(client: Pick<PrismaClient, "chapterDomain">, env: Env): Promise<{ problems: string[]; notes: string[] }> {
  if ((await client.chapterDomain.count({ where: { chapterId: FIRST_CHAPTER_ID } })) > 0) {
    const notes = env.NEXTAUTH_URL?.trim() ? ["NEXTAUTH_URL has no effect any more and can be removed: the addresses are in the database"] : [];
    return { problems: [], notes };
  }
  const read = readFirstHostname(env);
  if ("problem" in read) return { problems: [read.problem], notes: [] };
  await client.chapterDomain.createMany({ data: { ...read, chapterId: FIRST_CHAPTER_ID, isPrimary: true }, skipDuplicates: true });
  return { problems: [], notes: [`The first chapter has the address ${read.hostname}, from NEXTAUTH_URL. From now on, the database counts.`] };
}

type Client = Pick<PrismaClient, "chapter">;

export type ImportResult = { result: "exists" } | { result: "imported"; settings: ChapterSettingsData } | { result: "failed"; problems: string[] };

/**
 * Fills in the first chapter from the variables and takes it live, if it is still
 * the empty draft from the migration. If two containers start at the same time,
 * the first one wins: for the second, the condition no longer holds.
 */
export async function importChapterSettings(client: Client, env: Env): Promise<ImportResult> {
  const empty = { id: FIRST_CHAPTER_ID, status: "DRAFT", shortName: null } satisfies Prisma.ChapterWhereInput;
  if ((await client.chapter.count({ where: empty })) === 0) return { result: "exists" };

  const read = readChapterVariables(env);
  if (!read.ok) return { result: "failed", problems: read.problems };

  const { count } = await client.chapter.updateMany({ where: empty, data: { ...read.settings, status: "LIVE" } });
  return count === 1 ? { result: "imported", settings: read.settings } : { result: "exists" };
}
