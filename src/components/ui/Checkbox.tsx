"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import FieldError from "./FieldError";
import { useFieldError } from "./useFieldError";

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  /** Without a label, name it with aria-label */
  label?: ReactNode;
  /** Below the label. Not part of it, so a click on a link in it doesn't tick the box */
  hint?: ReactNode;
  error?: string;
  /** Text when it is required and not ticked, if the general one doesn't fit */
  requiredText?: string;
  size?: "md" | "lg";
}

/** A real checkbox in the look of the theme. Several that belong together go into a FieldGroup. */
export default function Checkbox({
  label,
  hint,
  error,
  requiredText,
  size = "md",
  className = "",
  onChange,
  onInvalid,
  ...props
}: CheckboxProps) {
  const hintId = useId();
  const { message, errorId, fieldProps } = useFieldError<HTMLInputElement>({
    error,
    requiredText,
    hintId: hint ? hintId : undefined,
    onChange,
    onInvalid,
  });
  const box = (
    <span className={`relative inline-flex shrink-0 ${size === "lg" ? "size-6" : "size-5"}`}>
      <input
        type="checkbox"
        className={`peer size-full cursor-pointer appearance-none rounded-check border-ui bg-white shadow-well transition-colors hover:enabled:not-checked:bg-accent/30 checked:border-ink checked:bg-accent checked:shadow-raised disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
          message ? "border-danger" : "border-line-strong"
        }`}
        {...props}
        {...fieldProps}
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto hidden size-3/5 text-ink peer-checked:block"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={4}
      >
        <path strokeLinecap="square" strokeLinejoin="miter" d="M5 13l4 4L19 7" />
      </svg>
    </span>
  );
  if (!label) return box;
  return (
    <div className={className}>
      <label className={`flex items-start gap-3 ${props.disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
        {box}
        {/* Its text, not the box, lines up with text next to the checkbox */}
        <span className="min-w-0 self-baseline text-sm text-ink">{label}</span>
      </label>
      {message && (
        <div className="ml-8">
          <FieldError id={errorId}>{message}</FieldError>
        </div>
      )}
      {hint && <p id={hintId} className="mt-1 ml-8 text-sm text-gray-600">{hint}</p>}
    </div>
  );
}
