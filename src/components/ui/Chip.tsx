"use client";

import type { ReactNode } from "react";
import { choiceStyles } from "./choiceStyles";
import FilterIcon, { type FilterIconName } from "@/components/FilterIcon";

interface ChipProps {
  active: boolean;
  onClick: () => void;
  /** sm on the public page, where many fit into the sticky bar */
  size?: "sm" | "md";
  /** Turns into the check mark when the chip is on */
  icon?: FilterIconName;
  /** "Alle": no filter is set, so it is not marked as loudly as one that is */
  all?: boolean;
  /** Tooltip, e.g. the name behind a number */
  title?: string;
  children: ReactNode;
}

// The check mark takes the place of the icon or of padding: the chip keeps its width, so the next ones don't move away
const sizeStyles = {
  sm: { chip: "py-1 text-xs", plain: "px-4", marked: "gap-1 pl-1.5 pr-2", slot: "size-3.5" },
  md: { chip: "py-1.5 text-sm", plain: "px-5", marked: "gap-1.5 pl-2 pr-2.5", slot: "size-4" },
};

/**
 * Switches a filter on and off. Looks unlike a Button on purpose, because it
 * narrows a list and does nothing: small, plain text, a thin line, an icon.
 * When it is on, it is marked as if with a
 * highlighter, like everything that is chosen (choiceStyles.ts).
 */
export default function Chip({ active, onClick, size = "md", icon, all = false, title, children }: ChipProps) {
  const styles = sizeStyles[size];
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`inline-flex cursor-pointer items-center rounded-chip border focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${choiceStyles.press} ${styles.chip} ${
        active || icon ? styles.marked : styles.plain
      } ${!active ? choiceStyles.off : all ? "border-ink bg-muted text-ink shadow-raised" : choiceStyles.on}`}
    >
      {active ? (
        <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-ink ${all ? "text-white" : "text-accent"} motion-safe:animate-pop ${styles.slot}`}>
          <svg viewBox="0 0 24 24" className="size-2/3" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 13l5 5L20 6" />
          </svg>
        </span>
      ) : (
        icon && <FilterIcon name={icon} className={`text-primary ${styles.slot}`} />
      )}
      {/* The row lines up with its text, whether there is an icon before it or not */}
      <span className="self-baseline">{children}</span>
    </button>
  );
}
