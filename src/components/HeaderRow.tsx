"use client";

import { Link } from "@/i18n/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useChapter } from "@/components/ChapterProvider";
import NavIcon, { type NavIconName } from "@/components/NavIcon";
import { themeConfig, wordmarkClass } from "@/lib/theme";

export interface HeaderLink {
  href: string;
  label: string;
  // Shorter label below md, in case the normal one is too long
  mobileLabel?: string;
  // Replaces the label when even the short name wouldn't fit in the row otherwise
  icon: NavIconName;
}

interface Props {
  className: string;
  // Before the brand, e.g. the menu button in the internal area
  start?: ReactNode;
  brandHref: string;
  logo?: ReactNode;
  nameClass: string;
  // Addition after the name, e.g. "Wahlkampfaktionen" (only on wide screens)
  subtitle?: ReactNode;
  link?: HeaderLink;
}

// Levels, from the most detailed to the most compact: [name, link]
const LEVELS = [
  ["full", "text"],
  ["short", "text"],
  ["short", "icon"],
] as const;

/**
 * Row with brand and link in the fixed-height headers (h-16). Shows the full
 * name; if it doesn't fit next to the link (narrow phone, long name), first
 * the short name, and as a last resort an icon instead of the link label.
 */
export default function HeaderRow({ className, start, brandHref, logo, nameClass, subtitle, link }: Props) {
  const chapter = useChapter();
  const brandClass = `${nameClass} ${wordmarkClass(themeConfig(chapter.theme))}`;
  const [level, setLevel] = useState(0);
  const rowRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const name = nameRef.current;
    if (!row || !name) return;
    const check = () => {
      // Briefly set each level directly in the DOM and measure it. This happens
      // synchronously before painting; React then renders the chosen level.
      const parts = [...row.querySelectorAll<HTMLElement>("[data-fit]")];
      const saved = parts.map((p) => p.className);
      let fitting = LEVELS.length - 1;
      for (let i = 0; i < LEVELS.length; i++) {
        for (const p of parts) {
          p.className = p.dataset.fit!.split(" ").includes(String(i)) ? p.dataset.fitClass! : "hidden";
        }
        if (name.offsetHeight <= row.clientHeight) {
          fitting = i;
          break;
        }
      }
      parts.forEach((p, i) => (p.className = saved[i]));
      setLevel(fitting);
    };
    check();
    // Row: screen width; name: a late-loaded font changes its width
    const observer = new ResizeObserver(check);
    observer.observe(row);
    observer.observe(name);
    return () => observer.disconnect();
  }, []);

  // Part that is only visible on the given levels
  const fit = (variant: string, base: string) => {
    const levels = LEVELS.flatMap(([n, l], i) => (n === variant || l === variant ? [i] : []));
    return {
      "data-fit": levels.join(" "),
      "data-fit-class": base,
      className: levels.includes(level) ? base : "hidden",
    };
  };

  return (
    <div ref={rowRef} className={className}>
      <div className="flex items-center gap-3">
        {start}
        <Link href={brandHref} className="flex items-center gap-2">
          {logo}
          <div ref={nameRef}>
            <span {...fit("full", brandClass)}>{chapter.fullName}</span>
            <span {...fit("short", brandClass)}>{chapter.shortName}</span>
            {subtitle}
          </div>
        </Link>
      </div>
      {link && (
        <Link
          href={link.href}
          aria-label={link.label.replace(/\s*→$/, "")}
          title={LEVELS[level][1] === "icon" ? link.label.replace(/\s*→$/, "") : undefined}
          className="shrink-0 text-right text-sm font-medium text-white/70 hover:text-white transition-colors"
        >
          <span {...fit("text", "block max-w-24 md:max-w-none")}>
            {link.mobileLabel ? (
              <>
                <span className="md:hidden">{link.mobileLabel}</span>
                <span className="hidden md:inline">{link.label}</span>
              </>
            ) : (
              link.label
            )}
          </span>
          <span {...fit("icon", "block p-2 -mr-2")}>
            <NavIcon name={link.icon} />
          </span>
        </Link>
      )}
    </div>
  );
}
