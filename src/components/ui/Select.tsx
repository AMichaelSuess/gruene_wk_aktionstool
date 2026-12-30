"use client";

import { forwardRef, type SelectHTMLAttributes } from "react";
import FieldError from "./FieldError";
import { useFieldError } from "./useFieldError";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  /** ID of a hint the caller shows below the field, instead of `hint` */
  hintId?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}

const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, hint, hintId, error, options, placeholder, className = "", id, onChange, onInvalid, ...props }, ref) => {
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
        <select
          ref={ref}
          id={selectId}
          className={`w-full px-3 py-2 rounded-control border-ui bg-white transition-shadow focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
            message
              ? "border-danger"
              : "border-line-strong"
          } ${className}`}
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
        {message && <FieldError id={errorId}>{message}</FieldError>}
      </div>
    );
  }
);

Select.displayName = "Select";

export default Select;
