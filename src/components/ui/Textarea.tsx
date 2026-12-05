"use client";

import { forwardRef, type TextareaHTMLAttributes } from "react";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

// Mehrzeiliges Gegenstück zu Input, gleiche Beschriftung und Rahmen
const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, hint, error, className = "", id, rows = 3, ...props }, ref) => {
    const textareaId = id || label?.toLowerCase().replace(/\s+/g, "-");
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
          className={`w-full px-3 py-2 rounded-control border-ui bg-white transition-shadow focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus placeholder:text-gray-400 resize-y ${
            error
              ? "border-danger"
              : "border-line-strong"
          } ${className}`}
          {...props}
        />
        {error && <p className="mt-1 text-sm font-bold text-danger">{error}</p>}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";

export default Textarea;
