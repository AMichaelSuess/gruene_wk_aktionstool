"use client";

import type { ReactNode } from "react";
import { choiceStyles } from "./choiceStyles";

interface ChoiceGroupProps<T extends string> {
  /** Name of the group for screen readers */
  label: string;
  options: { value: T; label: ReactNode; icon?: ReactNode; lang?: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/**
 * One of a few options, applied with the click. Shows which one is set, unlike
 * the filled buttons that save a form. Buttons instead of radio buttons, because
 * the arrow keys would otherwise apply every option they pass.
 */
export default function ChoiceGroup<T extends string>({ label, options, value, onChange, disabled }: ChoiceGroupProps<T>) {
  return (
    <div className="flex flex-wrap gap-3" role="group" aria-label={label}>
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            lang={option.lang}
            aria-pressed={chosen}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-11 items-center gap-3 rounded-chip border px-4 py-2 font-bold cursor-pointer ${choiceStyles.press} disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
              chosen ? choiceStyles.on : choiceStyles.off
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-5 shrink-0 items-center justify-center rounded-full border-ui bg-white ${chosen ? "border-ink" : "border-line-strong shadow-well"}`}
            >
              {chosen && <span className="size-2.5 rounded-full bg-ink" />}
            </span>
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
