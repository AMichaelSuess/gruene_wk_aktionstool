"use client";

import { useEffect, useRef, useState } from "react";
import { useChapter, useThemePreview } from "@/components/ChapterProvider";
import Card from "@/components/ui/Card";
import { THEME_NAMES, type ThemeName } from "@/lib/theme";

const nameOf = (theme: ThemeName) => theme[0].toUpperCase() + theme.slice(1);

/** Shows the whole page in another theme until the person leaves the showcase */
export default function ThemeSwitcher() {
  const { theme } = useChapter();
  const setPreview = useThemePreview();
  const ofChapter = useRef(theme);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  // The CSS variables hang on <html>, which the root layout renders on the server
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const original = ofChapter.current;
    return () => {
      document.documentElement.dataset.theme = original;
      setPreview(null);
    };
  }, [setPreview]);

  return (
    <div
      ref={box}
      className="relative w-full sm:w-64"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        box.current?.querySelector("button")?.focus();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="showcase-themes"
        onClick={() => setOpen(!open)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-control border-ui border-line-strong bg-white p-2 text-left hover:bg-accent/30 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
      >
        <span aria-hidden="true" className="flex shrink-0">
          {["bg-primary", "bg-accent", "bg-danger"].map((color) => (
            <span key={color} className={`-mr-2 size-7 rounded-full border-2 border-white last:mr-0 ${color}`} />
          ))}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-xs text-gray-600">Theme</span> <span className="block font-bold text-ink">{nameOf(theme)}</span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`mr-1 size-5 shrink-0 text-primary transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <Card id="showcase-themes" role="group" aria-label="Themes" size="none" elevation="raised" className="absolute inset-x-0 top-full z-30 mt-2">
          <div className="max-h-96 space-y-2 overflow-y-auto p-2">
            {THEME_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={name === theme}
                onClick={() => {
                  setPreview(name);
                  setOpen(false);
                  box.current?.querySelector("button")?.focus();
                }}
                className={`block w-full cursor-pointer rounded-control p-2 text-left focus:outline-none focus-visible:outline-[3px] focus-visible:-outline-offset-3 focus-visible:outline-focus ${
                  name === theme ? "bg-accent" : "hover:bg-accent/30"
                }`}
              >
                <Preview theme={name} />
                <span className="mt-1.5 flex items-center justify-between text-sm font-bold text-ink">
                  {nameOf(name)}
                  {name === theme && <span aria-hidden="true">✓</span>}
                </span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

/** A tiny page in the colors, font and corners of a theme. All of it comes from its variables in globals.css */
function Preview({ theme }: { theme: ThemeName }) {
  return (
    <span aria-hidden="true" data-theme={theme} className="block overflow-hidden rounded-control border border-gray-400 bg-canvas font-sans">
      <span className="block bg-chrome px-3 py-1 font-headline text-sm font-bold text-accent case-ui">Join in</span>
      <span className="flex items-center gap-2 px-3 py-2.5">
        <span className="rounded-button border-ui border-line bg-primary px-2.5 py-0.5 text-xs font-bold text-white shadow-ui-sm case-ui">Aa</span>
        <span className="rounded-button border-ui border-line bg-danger px-2.5 py-0.5 text-xs font-bold text-white shadow-ui-sm case-ui">Aa</span>
        <span className="rounded-chip border border-ink bg-accent px-2.5 py-0.5 text-xs text-ink">Aa</span>
      </span>
    </span>
  );
}
