import { connection } from "next/server";
import type { ChapterInfo } from "@/lib/chapter";
import { getChapterSettings } from "@/lib/chapter-settings";

/**
 * The settings for server components. Waits for a request first, so
 * `next build` never renders a page that needs them: it has no database, and
 * the same build serves every chapter.
 */
export async function getPageSettings(): Promise<ChapterInfo> {
  await connection();
  return getChapterSettings();
}
