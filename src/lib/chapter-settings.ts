/**
 * Reads the settings of the chapters for the server: pages, API routes, emails,
 * exports and cron jobs. Pages use getPageSettings() instead.
 */
import { headers } from "next/headers";
import { logServerError } from "@/lib/audit";
import type { ChapterInfo, PublicChapterInfo } from "@/lib/chapter";
import { resolveSettings } from "@/lib/chapter-defaults";
import { isComplete, missingSettings } from "@/lib/chapter-schema";
import { prisma } from "@/lib/db";
import { normalizeHost } from "@/lib/hosts";

const MAX_AGE_MS = 60_000;

interface Loaded {
  /** Chapters that are live or archived, by ID. A draft has no address yet */
  chapters: Map<string, ChapterInfo>;
  /** Which chapter each hostname belongs to */
  hosts: Map<string, string>;
  loadedAt: number;
}

// The proxy and the pages are separate bundles in the same process: only the
// global object is shared between them
const store = globalThis as unknown as { chapters?: Loaded };

/** After a change: the next request reads the database again */
export function forgetChapterSettings() {
  delete store.chapters;
}

/** All of them at once: there are only a handful */
async function load(): Promise<Loaded> {
  const rows = await prisma.chapter.findMany({ where: { status: { in: ["LIVE", "ARCHIVED"] } }, include: { domains: true }, orderBy: { createdAt: "asc" } });
  const loaded: Loaded = { chapters: new Map(), hosts: new Map(), loadedAt: Date.now() };
  for (const { domains, ...row } of rows) {
    const hostname = domains.find(({ isPrimary }) => isPrimary)?.hostname;
    if (!hostname || !isComplete(row)) {
      // A mistake in one chapter must not take down the others
      const missing = [...(hostname ? [] : ["primary domain"]), ...missingSettings(row)].join(", ");
      logServerError("chapter settings", new Error(`Chapter ${row.id} is incomplete: ${missing}`));
      continue;
    }
    const chapter = resolveSettings({ ...row, hostname });
    loaded.chapters.set(row.id, row.status === "ARCHIVED" ? { ...chapter, archived: true } : chapter);
    for (const domain of domains) loaded.hosts.set(domain.hostname, row.id);
  }
  return loaded;
}

/** From the database at most every 60 seconds */
async function loadedChapters(): Promise<Loaded> {
  const cached = store.chapters;
  if (cached && Date.now() - cached.loadedAt < MAX_AGE_MS) return cached;
  try {
    return (store.chapters = await load());
  } catch (error) {
    // A short outage of the database shouldn't take down pages that don't need it
    if (!cached) throw error;
    logServerError("chapter settings, using the ones from before", error);
    return cached;
  }
}

/** The chapter with this address, also an archived one; null for a host nobody has registered and for a draft */
export async function chapterOfHost(host: string | null): Promise<ChapterInfo | null> {
  const { chapters, hosts } = await loadedChapters();
  return chapters.get(hosts.get(normalizeHost(host) ?? "") ?? "") ?? null;
}

/**
 * The settings of a chapter; without an ID, of the one whose address the request
 * came to. Only the header "Host" counts: a visitor could send any
 * "X-Forwarded-Host". Jobs and scripts have no such request and name the chapter.
 */
export async function getChapterSettings(id?: string): Promise<ChapterInfo> {
  const chapter = id ? (await loadedChapters()).chapters.get(id) : await chapterOfHost((await headers()).get("host"));
  if (!chapter) throw new Error(id ? `Chapter ${id} is not open` : "No chapter has this host");
  return chapter;
}

/** Every chapter that is live, for the cron jobs */
export async function liveChapters(): Promise<ChapterInfo[]> {
  return (await openedChapters()).filter(({ archived }) => !archived);
}

/** The archived ones, too: for the clean-up, which goes on there */
export async function openedChapters(): Promise<ChapterInfo[]> {
  return [...(await loadedChapters()).chapters.values()];
}

/** Only what the browser needs */
export function publicSettings(chapter: ChapterInfo): PublicChapterInfo {
  return {
    shortName: chapter.shortName,
    fullName: chapter.fullName,
    theme: chapter.theme,
    mapLatitude: chapter.mapLatitude,
    mapLongitude: chapter.mapLongitude,
    mapZoom: chapter.mapZoom,
    districtType: chapter.districtType,
    showDistrictNumbers: chapter.showDistrictNumbers,
  };
}
