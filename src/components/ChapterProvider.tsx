"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PublicChapterInfo } from "@/lib/chapter";

const ChapterContext = createContext<PublicChapterInfo | null>(null);

/** Hands the settings of the chapter from the root layout to all client components */
export default function ChapterProvider({ chapter, children }: { chapter: PublicChapterInfo; children: ReactNode }) {
  return <ChapterContext value={chapter}>{children}</ChapterContext>;
}

/** Names, theme, map and district labels of the chapter */
export function useChapter(): PublicChapterInfo {
  const chapter = useContext(ChapterContext);
  if (!chapter) throw new Error("useChapter() needs the ChapterProvider of the root layout");
  return chapter;
}
