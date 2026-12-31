"use client";

import { forwardRef, type InputHTMLAttributes } from "react";
import FieldError from "./FieldError";
import { fieldClassName } from "./fieldStyles";
import { useFieldError } from "./useFieldError";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  /** ID of a hint the caller shows below the field, instead of `hint` */
  hintId?: string;
  /** Small and only as wide as needed, for a filter bar */
  compact?: boolean;
  /** Without border and corners, inside of something that has them (ListFilter) */
  bare?: boolean;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, hintId, error, compact = false, bare = false, className = "", id, onChange, onInvalid, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");
    const { message, errorId, fieldProps } = useFieldError<HTMLInputElement>({ error, hintId, onChange, onInvalid });
    return (
      <div className={compact ? "min-w-0 flex-1 sm:flex-none" : "w-full"}>
        {label && (
          // May wrap: long labels were otherwise wider than the screen on phones
          <label htmlFor={inputId} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-1">
            <span className="text-sm font-bold case-ui tracking-ui text-ink">{label}</span>
            {hint && <span className="text-xs text-gray-500 font-normal normal-case tracking-normal">{hint}</span>}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={`${fieldClassName({ kind: "text", error: !!message, bare })} ${compact ? "px-2 py-1 text-sm" : "px-3 py-2"} ${bare ? "[&::-webkit-search-cancel-button]:hidden" : ""} ${className}`}
          {...props}
          {...fieldProps}
        />
        {message && <FieldError id={errorId}>{message}</FieldError>}
      </div>
    );
  }
);

Input.displayName = "Input";

export default Input;
