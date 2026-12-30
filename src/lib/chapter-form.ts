/**
 * The settings of a chapter, its districts and addresses, as the form on the page of the chapter
 * (/manage/platform/[id]) reads and saves them.
 */
import type { Chapter, Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { rule, type ValidationRule } from "@/lib/api-errors";
import { audit } from "@/lib/audit";
import { defaultSettings, missingSettings } from "@/lib/chapter-defaults";
import { comparable, readPlatformDefaults } from "@/lib/chapter-import";
import { draftFormSchema, settingsFormSchema, type DraftFormData } from "@/lib/chapter-schema";
import { forgetChapterSettings, getChapterSettings } from "@/lib/chapter-settings";
import { prisma } from "@/lib/db";
import { findCity } from "@/lib/geocoding";
import { originOf } from "@/lib/hosts";
import { replaceDomains } from "@/lib/platform-chapters";
import { Refusal } from "@/lib/platform-route";
import { addressesSchema, districtsSchema, type DistrictInput } from "@/lib/validators";

/** "2026-10", as the schema reads it */
const monthOf = (date: Date | null) => date?.toISOString().slice(0, 7) ?? null;

/** The stored settings the way saveSettings() takes them; null = the default applies, or missing in a draft */
function formSettings(chapter: Chapter) {
  const { id: _id, status: _status, createdAt: _createdAt, updatedAt: _updatedAt, mapLatitude: _lat, mapLongitude: _lon, mapZoom: _zoom, ...settings } = chapter;
  return { ...settings, privacyPolicyDate: monthOf(settings.privacyPolicyDate) };
}

/** The settings, what applies while one of them is empty, the districts, and the addresses with the main one first. Throws if there is no such chapter */
export async function readSettings(chapterId: string) {
  const [chapter, districts, domains] = await Promise.all([
    prisma.chapter.findUniqueOrThrow({ where: { id: chapterId } }),
    prisma.district.findMany({ where: { chapterId }, select: { number: true, name: true }, orderBy: { number: "asc" } }),
    prisma.chapterDomain.findMany({ where: { chapterId }, select: { hostname: true }, orderBy: [{ isPrimary: "asc" }, { createdAt: "asc" }] }),
  ]);
  const defaults = defaultSettings(readPlatformDefaults(process.env).defaults);
  return {
    settings: formSettings(chapter),
    defaults: { ...defaults, privacyPolicyDate: monthOf(defaults.privacyPolicyDate) },
    districts,
    addresses: domains.map(({ hostname }) => ({ hostname, origin: originOf(hostname) })),
  };
}

/** Like an error of the schema */
const refuse = (fields: string[], message: ValidationRule) =>
  new ZodError(fields.map((field) => ({ code: "custom", path: [field], message: rule(message), input: undefined })));

/** What the map shows while no action is on it: the city, looked up only when it is a new one */
async function mapOf(city: string | null, current: Chapter) {
  if (city === null) return { place: null, map: { mapLatitude: null, mapLongitude: null, mapZoom: null } };
  if (city === current.geocodingCity && current.mapLatitude !== null) return { place: null, map: {} };
  // The search wants to know who is asking: the chapter whose address is used, because a draft may lack its website
  const asking = await getChapterSettings();
  const found = await findCity(asking, city).catch(() => {
    throw new Refusal("mapSearchFailed", 503);
  });
  if (!found) throw refuse(["geocodingCity"], "placeNotFound");
  return { place: found.name, map: { mapLatitude: found.latitude, mapLongitude: found.longitude, mapZoom: found.zoom } };
}

/**
 * Replaces the districts; true if that changed something. The number says which one is meant.
 * One with a new number and the name of one that is gone is the same with another number.
 * A district that is in use can't be left out.
 */
async function replaceDistricts(tx: Prisma.TransactionClient, chapterId: string, districts: DistrictInput[]): Promise<boolean> {
  const existing = await tx.district.findMany({ where: { chapterId }, include: { _count: { select: { teams: true, actions: true, statistics: true } } } });
  const known = new Map(existing.map((district) => [district.number, district]));
  const numbers = new Set(districts.map(({ number }) => number));
  const gone = existing.filter(({ number }) => !numbers.has(number));
  let changed = false;

  const added: DistrictInput[] = [];
  for (const district of districts.filter(({ number }) => !known.has(number))) {
    const index = gone.findIndex(({ name }) => name === district.name);
    if (index < 0) {
      added.push(district);
      continue;
    }
    const [{ id }] = gone.splice(index, 1);
    await tx.district.update({ where: { chapterId, id }, data: { number: district.number } });
    changed = true;
  }
  if (gone.some(({ _count }) => _count.teams + _count.actions + _count.statistics > 0)) throw new Refusal("districtInUse", 409);
  if (gone.length > 0) await tx.district.deleteMany({ where: { chapterId, id: { in: gone.map(({ id }) => id) } } });
  if (added.length > 0) await tx.district.createMany({ data: added.map(({ number, name }) => ({ chapterId, number, name })) });
  for (const { number, name } of districts) {
    const district = known.get(number);
    if (!district || district.name === name) continue;
    await tx.district.update({ where: { chapterId, id: district.id }, data: { name } });
    changed = true;
  }
  return changed || gone.length + added.length > 0;
}

/**
 * Replaces all settings, districts and addresses; a setting that is left out becomes empty. Counts from the
 * next request on. Throws a ZodError if something is wrong, or missing in a chapter that is no
 * draft any more. Returns what is stored now, and the place where a new city was found.
 */
export async function saveSettings(chapterId: string, body: unknown, adminId: string) {
  const where = { id: chapterId };
  const current = await prisma.chapter.findUniqueOrThrow({ where });
  const draft = current.status === "DRAFT";
  const settings: DraftFormData = (draft ? draftFormSchema : settingsFormSchema).parse(body);
  const { districts } = districtsSchema.parse(body);
  const { mainAddress, otherAddresses } = addressesSchema.parse(body);
  if (!draft) {
    // Without a default for it, an empty setting would keep the server from starting
    const missing = missingSettings(settings, readPlatformDefaults(process.env).defaults);
    if (missing.length > 0) throw refuse(missing, "required");
    if (districts.length === 0) throw refuse(["districts"], "required");
    // Nobody could open the chapter, and links in emails would lead nowhere
    if (mainAddress === null) throw refuse(["mainAddress"], "required");
  }
  const { place, map } = await mapOf(settings.geocodingCity, current);

  const hostnames = mainAddress === null ? [] : [mainAddress, ...otherAddresses];
  const { districtsChanged, addressesChanged } = await prisma.$transaction(async (tx) => {
    await tx.chapter.update({ where, data: { ...settings, ...map } });
    return { districtsChanged: await replaceDistricts(tx, chapterId, districts), addressesChanged: await replaceDomains(tx, chapterId, hostnames) };
  });
  forgetChapterSettings();

  // Names of the settings only, never their values
  const fields: string[] = (Object.keys(settings) as (keyof DraftFormData)[]).filter((field) => comparable(settings[field]) !== comparable(current[field]));
  audit("SETTINGS_CHANGED", adminId, { chapterId, fields: districtsChanged ? [...fields, "districts"] : fields });
  if (addressesChanged) audit("DOMAINS_CHANGED", adminId, { chapterId, hostnames });
  return { ...(await readSettings(chapterId)), place };
}
