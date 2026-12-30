/**
 * Managing all chapters, for the page "Kreisverbände" (/manage/platform): their status and
 * addresses. The settings are in src/lib/chapter-form.ts. Nothing here is about people: whoever
 * manages the members, actions and signups of a chapter does it at its own address.
 */
import type { ChapterDomain, Chapter, Prisma } from "@prisma/client";
import { todayInBerlin } from "@/lib/action-time";
import { audit } from "@/lib/audit";
import { chapterDb } from "@/lib/chapter-db";
import { missingSettings } from "@/lib/chapter-defaults";
import { readPlatformDefaults } from "@/lib/chapter-import";
import { isMapSetting, REQUIRED_SETTINGS } from "@/lib/chapter-schema";
import { forgetChapterSettings } from "@/lib/chapter-settings";
import { prisma } from "@/lib/db";
import { originOf } from "@/lib/hosts";
import { hasOperator } from "@/lib/platform-config";
import { Refusal } from "@/lib/platform-route";
import { isUniqueViolation } from "@/lib/prisma-errors";
import { chapterStatusSchema, newChapterSchema } from "@/lib/validators";

type Row = Chapter & { domains: ChapterDomain[] };
const WITH_DOMAINS = { domains: { orderBy: [{ isPrimary: "asc" }, { createdAt: "asc" }] } } satisfies Prisma.ChapterInclude;

/** Actions that people still expect to take place */
const upcoming = () => ({ date: { gte: new Date(todayInBerlin()) }, status: { not: "CANCELLED" } }) satisfies Prisma.ActionWhereInput;

const missingIn = (chapter: Chapter) => [
  // The map comes with the city
  ...REQUIRED_SETTINGS.filter((field) => !isMapSetting(field) && chapter[field] === null),
  ...missingSettings(chapter, readPlatformDefaults(process.env).defaults),
];

async function detailsOf(chapter: Row, currentId: string) {
  const db = chapterDb(chapter.id);
  const [districts, upcomingActions, otherLive] = await Promise.all([
    db.district.count(),
    db.action.count({ where: upcoming() }),
    prisma.chapter.count({ where: { status: "LIVE", id: { not: chapter.id } } }),
  ]);
  const missing = {
    settings: missingIn(chapter),
    domain: !chapter.domains.some(({ isPrimary }) => isPrimary),
    districts: districts === 0,
    // With several chapters, the privacy policies have to say who runs the app
    operator: otherLive > 0 && !hasOperator(),
  };
  return {
    id: chapter.id,
    status: chapter.status,
    fullName: chapter.fullName ?? "",
    shortName: chapter.shortName ?? "",
    /** The one whose address the request came to */
    current: chapter.id === currentId,
    /** The primary one first */
    domains: chapter.domains.map(({ hostname, isPrimary }) => ({ hostname, origin: originOf(hostname), primary: isPrimary === true })),
    upcomingActions,
    /** What has to be done before it can go live */
    missing,
    ready: missing.settings.length === 0 && !missing.domain && !missing.districts && !missing.operator,
  };
}

export async function listChapters(currentId: string) {
  const chapters = await prisma.chapter.findMany({ include: WITH_DOMAINS, orderBy: { createdAt: "asc" } });
  return Promise.all(chapters.map((chapter) => detailsOf(chapter, currentId)));
}

/** Throws for an ID that doesn't exist: platformRoute() answers 404 */
const findChapter = (id: string): Promise<Row> => prisma.chapter.findUniqueOrThrow({ where: { id }, include: WITH_DOMAINS });

export const readChapter = async (id: string, currentId: string) => detailsOf(await findChapter(id), currentId);

/** The address belongs to another chapter: the hostname is the key of the table */
async function takingHostnames<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw isUniqueViolation(error) ? new Refusal("hostnameTaken", 409) : error;
  }
}

/** Replaces all addresses; the first one becomes the primary one. True if that changed something */
export async function replaceDomains(tx: Prisma.TransactionClient, chapterId: string, hostnames: string[]): Promise<boolean> {
  const { domains } = await tx.chapter.findUniqueOrThrow({ where: { id: chapterId }, include: WITH_DOMAINS });
  const known = domains.map(({ hostname }) => hostname);
  if (known[0] === hostnames[0] && known.length === hostnames.length && known.every((hostname) => hostnames.includes(hostname))) return false;
  await tx.chapterDomain.deleteMany({ where: { chapterId, hostname: { notIn: hostnames } } });
  await tx.chapterDomain.updateMany({ where: { chapterId }, data: { isPrimary: null } });
  const added = hostnames.filter((hostname) => !known.includes(hostname));
  await takingHostnames(() => tx.chapterDomain.createMany({ data: added.map((hostname) => ({ hostname, chapterId })) }));
  if (hostnames.length > 0) await tx.chapterDomain.update({ where: { hostname: hostnames[0], chapterId }, data: { isPrimary: true } });
  return true;
}

/** A draft that nobody can open yet */
export async function createChapter(body: unknown, adminId: string) {
  const { hostname, ...names } = newChapterSchema.parse(body);
  const { id } = await takingHostnames(() => prisma.chapter.create({ data: { ...names, domains: { create: { hostname, isPrimary: true } } } }));
  audit("CHAPTER_CREATED", adminId, { chapterId: id });
  return { id };
}

/** DRAFT → LIVE → ARCHIVED, and back to LIVE */
export async function changeStatus(id: string, body: unknown, { adminId, currentId }: { adminId: string; currentId: string }) {
  const { status } = chapterStatusSchema.parse(body);
  const chapter = await findChapter(id);
  if (status === chapter.status) throw new Refusal("chapterStatus", 409);

  if (status === "ARCHIVED") {
    if (chapter.status !== "LIVE") throw new Refusal("chapterStatus", 409);
    if (id === currentId) throw new Refusal("cannotArchiveOwnChapter", 409);
    // Nobody would remind the people who signed up, or tell them about changes
    const { count } = await prisma.chapter.updateMany({ where: { id, status: "LIVE", actions: { none: upcoming() } }, data: { status } });
    if (count !== 1) throw new Refusal("chapterHasActions", 409);
  } else {
    if (!(await detailsOf(chapter, currentId)).ready) throw new Refusal("chapterIncomplete", 409);
    const { count } = await prisma.chapter.updateMany({ where: { id, status: chapter.status }, data: { status } });
    if (count !== 1) throw new Refusal("chapterStatus", 409);
  }
  forgetChapterSettings();
  audit("CHAPTER_STATUS_CHANGED", adminId, { chapterId: id, from: chapter.status, to: status });

  return readChapter(id, currentId);
}
