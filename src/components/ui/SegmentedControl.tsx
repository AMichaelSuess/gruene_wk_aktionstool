"use client";

import FilterIcon, { type FilterIconName } from "@/components/FilterIcon";
import { choiceStyles } from "./choiceStyles";

interface SegmentedControlProps<T extends string> {
  /** Name of the group for screen readers */
  label: string;
  options: { value: T; label: string; icon?: FilterIconName }[];
  value: T;
  onChange: (value: T) => void;
}

/** Switches between views of the same content, e.g. list and map: a recessed track, the chosen view lies on it */
export default function SegmentedControl<T extends string>({ label, options, value, onChange }: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-fit max-w-full gap-1 rounded-[calc(var(--t-radius-chip)+0.25rem)] border border-line-strong bg-muted p-1 shadow-well"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-chip border px-3.5 py-1 text-sm font-bold focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${choiceStyles.press} ${
            option.value === value ? choiceStyles.on : "border-transparent text-ink hover:bg-white"
          }`}
        >
          {option.icon && <FilterIcon name={option.icon} />}
          {option.label}
        </button>
      ))}
    </div>
  );
}
