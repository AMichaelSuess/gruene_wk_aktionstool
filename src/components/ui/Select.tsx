"use client";

import { forwardRef, type SelectHTMLAttributes } from "react";
import FieldError from "./FieldError";
import { fieldClassName } from "./fieldStyles";
import { useFieldError } from "./useFieldError";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  /** ID of a hint the caller shows below the field, instead of `hint` */
  hintId?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  /** Without border and corners, inside of something that has them (ListFilter) */
  bare?: boolean;
}

const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, hint, hintId, error, options, placeholder, bare = false, className = "", id, onChange, onInvalid, ...props }, ref) => {
    const selectId = id || label?.toLowerCase().replace(/\s+/g, "-");
    const { message, errorId, fieldProps } = useFieldError<HTMLSelectElement>({ error, hintId, onChange, onInvalid });
    return (
      <div className="w-full">
        {label && (
          // Like Input: may wrap
          <label htmlFor={selectId} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-1">
            <span className="text-sm font-bold case-ui tracking-ui text-ink">{label}</span>
            {hint && <span className="text-xs text-gray-500 font-normal normal-case tracking-normal">{hint}</span>}
          </label>
        )}
        <div className="group relative">
          <select
            ref={ref}
            id={selectId}
            // As high as an Input next to it
            className={`${fieldClassName({ kind: "select", error: !!message, bare })} min-h-[calc(2.6rem+2*var(--t-border))] cursor-pointer appearance-none py-2 pl-3 pr-11 ${className}`}
            {...props}
            {...fieldProps}
          >
            {placeholder && (
              <option value="">{placeholder}</option>
            )}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {/* Our own arrow: the browser's looks different everywhere */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-control bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-white group-has-disabled:opacity-40"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </div>
        {message && <FieldError id={errorId}>{message}</FieldError>}
      </div>
    );
  }
);

Select.displayName = "Select";

export default Select;
