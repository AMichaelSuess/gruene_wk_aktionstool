"use client";

import { useEffect, useState } from "react";
import { readJson, type MyChapter } from "@/lib/api";

/** Sent when the status of a chapter has changed, so the menu knows without a reload */
export const CHAPTERS_CHANGED = "chapters-changed";

/** The chapters the person can log in to; empty until they are loaded, or if that fails */
export function useMyChapters(): MyChapter[] {
  const [chapters, setChapters] = useState<MyChapter[]>([]);
  useEffect(() => {
    let current = true;
    const load = () =>
      void fetch("/api/me/chapters")
        .then((res) => (res.ok ? readJson<MyChapter[]>(res) : []))
        .then((loaded) => {
          if (current) setChapters(loaded);
        })
        // Only a shortcut: every page works without it
        .catch(() => undefined);
    load();
    window.addEventListener(CHAPTERS_CHANGED, load);
    return () => {
      current = false;
      window.removeEventListener(CHAPTERS_CHANGED, load);
    };
  }, []);
  return chapters;
}
