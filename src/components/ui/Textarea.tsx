"use client";

import { forwardRef, type TextareaHTMLAttributes } from "react";
import FieldError from "./FieldError";
import { fieldClassName } from "./fieldStyles";
import { useFieldError } from "./useFieldError";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  /** ID of a hint the caller shows below the field, instead of `hint` */
  hintId?: string;
}

// Multi-line counterpart to Input, same label and border
const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, hint, hintId, error, className = "", id, rows = 3, onChange, onInvalid, ...props }, ref) => {
    const textareaId = id || label?.toLowerCase().replace(/\s+/g, "-");
    const { message, errorId, fieldProps } = useFieldError<HTMLTextAreaElement>({ error, hintId, onChange, onInvalid });
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={textareaId} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-1">
            <span className="text-sm font-bold case-ui tracking-ui text-ink">{label}</span>
            {hint && <span className="text-xs text-gray-500 font-normal normal-case tracking-normal">{hint}</span>}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          className={`${fieldClassName({ kind: "text", error: !!message })} px-3 py-2 resize-y ${className}`}
          {...props}
          {...fieldProps}
        />
        {message && <FieldError id={errorId}>{message}</FieldError>}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";

export default Textarea;
