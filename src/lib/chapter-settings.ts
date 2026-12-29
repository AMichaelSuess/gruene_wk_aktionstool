/**
 * Reads the settings of the chapter for the server: pages, API routes, emails,
 * exports and cron jobs. Pages use getPageSettings() instead.
 */
import type { Chapter } from "@prisma/client";
import type { Locale } from "@/i18n/locales";
import type { ChapterInfo, PublicChapterInfo } from "@/lib/chapter";
import { resolveSettings } from "@/lib/chapter-defaults";
import { isComplete } from "@/lib/chapter-schema";
import { FIRST_CHAPTER_ID, readPlatformDefaults } from "@/lib/chapter-import";
import { prisma } from "@/lib/db";
import { platformConfig } from "@/lib/platform-config";

const MAX_AGE_MS = 60_000;

interface Cached {
  chapter: ChapterInfo;
  loadedAt: number;
}

// The proxy and the pages are separate bundles in the same process: only the
// global object is shared between them
const store = globalThis as unknown as { chapterSettings?: Cached };

/** After a change: the next request reads the database again */
export function forgetChapterSettings() {
  delete store.chapterSettings;
}

function load(): Promise<Chapter | null> {
  return prisma.chapter.findUnique({ where: { id: FIRST_CHAPTER_ID } });
}

/** The settings of the chapter, from the database at most every 60 seconds */
export async function getChapterSettings(): Promise<ChapterInfo> {
  const cached = store.chapterSettings;
  if (cached && Date.now() - cached.loadedAt < MAX_AGE_MS) return cached.chapter;

  let settings: Chapter | null;
  try {
    settings = await load();
  } catch (error) {
    // A short outage of the database shouldn't take down pages that don't need it
    if (cached) return cached.chapter;
    throw error;
  }
  if (!settings || !isComplete(settings)) throw new Error("The chapter has no settings. The server imports them when it starts, see its log");
  const resolved = resolveSettings(settings, readPlatformDefaults(process.env).defaults);
  if (!resolved.ok) throw new Error(`Settings of the chapter are incomplete: ${resolved.missing.join(", ")}`);
  store.chapterSettings = { chapter: resolved.chapter, loadedAt: Date.now() };
  return resolved.chapter;
}

/** Only what the browser needs, for a page in this language */
export function publicSettings(chapter: ChapterInfo, locale: Locale): PublicChapterInfo {
  const { mapTileUrl, mapAttribution } = platformConfig();
  return {
    shortName: chapter.shortName,
    fullName: chapter.fullName,
    theme: chapter.theme,
    hero: chapter.hero[locale],
    mapLatitude: chapter.mapLatitude,
    mapLongitude: chapter.mapLongitude,
    mapZoom: chapter.mapZoom,
    districtType: chapter.districtType,
    showDistrictNumbers: chapter.showDistrictNumbers,
    mapTileUrl,
    mapAttribution,
  };
}
