"use client";

import { useEffect, useState } from "react";
import { readJson, type MyChapter } from "@/lib/api";

/** The chapters the person can log in to; empty until they are loaded, or if that fails */
export function useMyChapters(): MyChapter[] {
  const [chapters, setChapters] = useState<MyChapter[]>([]);
  useEffect(() => {
    let current = true;
    fetch("/api/me/chapters")
      .then((res) => (res.ok ? readJson<MyChapter[]>(res) : []))
      .then((loaded) => {
        if (current) setChapters(loaded);
      })
      // Only a shortcut: every page works without it
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);
  return chapters;
}
