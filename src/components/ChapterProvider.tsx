"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { PublicChapterInfo } from "@/lib/chapter";
import type { ThemeName } from "@/lib/theme";

const ChapterContext = createContext<PublicChapterInfo | null>(null);
const PreviewContext = createContext<(theme: ThemeName | null) => void>(() => {});

/** Hands the settings of the chapter from the root layout to all client components */
export default function ChapterProvider({ chapter, children }: { chapter: PublicChapterInfo; children: ReactNode }) {
  const [preview, setPreview] = useState<ThemeName | null>(null);
  const shown = useMemo(() => (preview ? { ...chapter, theme: preview } : chapter), [chapter, preview]);
  return (
    <PreviewContext value={setPreview}>
      <ChapterContext value={shown}>{children}</ChapterContext>
    </PreviewContext>
  );
}

/** Names, theme, map and district labels of the chapter */
export function useChapter(): PublicChapterInfo {
  const chapter = useContext(ChapterContext);
  if (!chapter) throw new Error("useChapter() needs the ChapterProvider of the root layout");
  return chapter;
}

/** Shows another theme in this tab only, null for that of the chapter. For the showcase; saves nothing. */
export const useThemePreview = () => useContext(PreviewContext);
