import type { ReactNode } from "react";

interface TagProps {
  children: ReactNode;
  onRemove?: () => void;
  /** What the "×" does, for screen readers */
  removeLabel?: string;
}

/** Something the person selected, in the color of everything that is chosen. Wraps, unlike a Badge, because titles can be long. */
export default function Tag({ children, onRemove, removeLabel }: TagProps) {
  return (
    <span className="inline-flex items-center gap-1 rounded-badge border border-ink bg-accent px-2.5 py-1 text-xs font-bold case-ui tracking-ui text-ink">
      {children}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="ml-0.5 cursor-pointer text-ink/70 transition-colors hover:text-ink focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
        >
          ×
        </button>
      )}
    </span>
  );
}
