"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { baseStyles, buttonHover, sizeStyles, variantStyles, type ButtonSize, type ButtonVariant } from "./buttonStyles";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", loading, className = "", children, disabled, ...props }, ref) => {
    const pressed = props["aria-pressed"] === true || props["aria-pressed"] === "true";
    // A selected toggle keeps its fill on hover, so a click shows its result right away
    const hover = pressed ? "" : buttonHover[variant];
    return (
      <button
        ref={ref}
        className={`${baseStyles} disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:press-none ${variantStyles[variant]} ${hover} ${sizeStyles[size]} ${className}`}
        disabled={disabled || loading}
        {...props}
      >
        {loading && (
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";

export default Button;
