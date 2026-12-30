"use client";

import { forwardRef, type InputHTMLAttributes } from "react";
import FieldError from "./FieldError";
import { useFieldError } from "./useFieldError";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  /** ID of a hint the caller shows below the field, instead of `hint` */
  hintId?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, hintId, error, className = "", id, onChange, onInvalid, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");
    const { message, errorId, fieldProps } = useFieldError<HTMLInputElement>({ error, hintId, onChange, onInvalid });
    return (
      <div className="w-full">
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
          className={`w-full px-3 py-2 rounded-control border-ui bg-white transition-shadow focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus placeholder:text-gray-400 ${
            message
              ? "border-danger"
              : "border-line-strong"
          } ${className}`}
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
