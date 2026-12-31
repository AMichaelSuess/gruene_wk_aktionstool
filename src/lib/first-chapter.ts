/**
 * The first chapter: the migrations create it as an empty draft, and the first
 * start fills it in with the values below and takes it live. They are never read
 * again after that: the database counts, and a change here has no effect on it.
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import type { ChapterSettingsData } from "@/lib/chapter-schema";
import { normalizeHost, originOf } from "@/lib/hosts";

/** Fixed, so that every start and later migrations find the same chapter. All others get a random ID */
export const FIRST_CHAPTER_ID = "0197a000-0000-7000-8000-000000000001";

export const FIRST_CHAPTER: ChapterSettingsData = {
  shortName: "B90/GRÜNE Leipzig",
  fullName: "BÜNDNIS 90/DIE GRÜNEN Leipzig",
  legalName: "BÜNDNIS 90/DIE GRÜNEN Kreisverband Leipzig",
  responsibleBody: "Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Leipzig",
  subtitle: "Wahlkampfteam",
  senderName: "BÜNDNIS 90/DIE GRÜNEN Leipzig",
  contactEmail: "info@gruene-leipzig.de",
  websiteUrl: "gruene-leipzig.de",
  imprintUrl: "https://gruene-leipzig.de/impressum/",

  addressStreet: "Hohe Straße 58",
  addressPostalCode: "04107",
  addressCity: "Leipzig",
  geocodingCity: "Leipzig",
  mapLatitude: 51.3397,
  mapLongitude: 12.3731,
  mapZoom: 12,

  supervisoryAuthorityName: "Sächsische Datenschutz- und Transparenzbeauftragte",
  supervisoryAuthorityStreet: "Maternistraße 17",
  supervisoryAuthorityPostalCode: "01067",
  supervisoryAuthorityCity: "Dresden",
  supervisoryAuthorityPhone: "+49 351 85471-101",
  supervisoryAuthorityEmail: "post@sdtb.sachsen.de",
  supervisoryAuthorityUrl: "https://www.datenschutz.sachsen.de",

  dpoName: "Vetter Consulting",
  dpoStreet: "Oschatzer Str. 46",
  dpoPostalCode: "01127",
  dpoCity: "Dresden",
  dpoEmail: null,
  dpoPhone: null,
  dpoContactUrl: "https://gruene-sachsen.de/datenschutz/anfrage-zum-datenschutz/",

  teamNames: "Euer Wahlkampfteam",
  theme: "EMERALD",
  defaultLanguage: null,
  districtType: "CITY_DISTRICT",
  showDistrictNumbers: false,
  privacyPolicyDate: new Date("2026-10-01T00:00:00Z"),

  embedDomains: [],
};

/** Created with the first chapter, one team each. The numbers only set the order */
export const FIRST_DISTRICTS = ["Mitte", "Nordost", "Ost", "Südost", "Süd", "Südwest", "West", "Alt-West", "Nordwest", "Nord"].map((name, i) => ({
  number: i + 1,
  name,
}));

/**
 * Fills in the first chapter, if it is still the empty draft from the migration, and
 * creates its districts and teams. A database from before the settings were in it has
 * such a draft, too, but its own districts and teams: they stay as they are.
 * True if it did. If two containers start at the same time, the first one wins:
 * for the second, the condition no longer holds.
 */
export async function fillFirstChapter(client: Pick<PrismaClient, "$transaction">): Promise<boolean> {
  const chapterId = FIRST_CHAPTER_ID;
  const empty = { id: chapterId, status: "DRAFT", shortName: null } satisfies Prisma.ChapterWhereInput;
  return client.$transaction(async (tx) => {
    const { count } = await tx.chapter.updateMany({ where: empty, data: { ...FIRST_CHAPTER, status: "LIVE" } });
    if (count !== 1) return false;
    if ((await tx.district.count({ where: { chapterId } })) > 0 || (await tx.team.count({ where: { chapterId } })) > 0) return true;
    for (const district of FIRST_DISTRICTS) {
      const { id: districtId } = await tx.district.create({ data: { chapterId, ...district } });
      await tx.team.create({ data: { chapterId, districtId, name: `Team ${district.name}` } });
    }
    return true;
  });
}

type Env = Record<string, string | undefined>;

/** The first address of the first chapter, from NEXTAUTH_URL: it differs between staging and production */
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
