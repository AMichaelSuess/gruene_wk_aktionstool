// Without "use client", so server components can use it for a link

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "outline" | "action" | "cta";
export type ButtonSize = "sm" | "md" | "lg";

const pressable = "hover:shadow-ui-sm hover:press-sm active:shadow-none active:press";

export const variantStyles: Record<ButtonVariant, string> = {
  primary: `bg-primary text-white border-ui border-line shadow-ui ${pressable}`,
  secondary: `bg-white text-ink border-ui border-line-strong shadow-ui ${pressable}`,
  danger: `bg-danger text-white border-ui border-line shadow-ui ${pressable}`,
  ghost: "bg-transparent text-primary border-ui border-transparent hover:border-line hover:shadow-ui",
  action: "bg-white text-ink border-ui border-line hover:border-primary hover:text-primary",
  outline:
    "bg-white text-primary border-ui border-primary shadow-ui-brand hover:shadow-ui-brand-sm hover:press-sm active:shadow-none active:press",
  // Signing up, the main thing on the public pages
  cta: `bg-cta text-cta-ink font-headline border-ui border-line shadow-ui ${pressable}`,
};

/** Fill on hover. A disabled button keeps its own; a link is never `:enabled` in CSS. */
export const buttonHover: Record<ButtonVariant, string> = {
  primary: "enabled:hover:bg-hover-primary enabled:hover:text-hover-primary-ink",
  secondary: "enabled:hover:bg-hover",
  danger: "enabled:hover:bg-hover-danger",
  ghost: "enabled:hover:bg-hover",
  action: "enabled:hover:bg-hover",
  outline: "enabled:hover:bg-hover",
  cta: "enabled:hover:bg-cta-hover",
};
const linkHover: Record<ButtonVariant, string> = {
  primary: "hover:bg-hover-primary hover:text-hover-primary-ink",
  secondary: "hover:bg-hover",
  danger: "hover:bg-hover-danger",
  ghost: "hover:bg-hover",
  action: "hover:bg-hover",
  outline: "hover:bg-hover",
  cta: "hover:bg-cta-hover",
};

export const sizeStyles: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-4 py-2 text-base",
  lg: "px-6 py-3 text-lg",
};

export const baseStyles =
  "inline-flex items-center rounded-button justify-center font-bold case-ui tracking-ui transition-all focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus";

/** Button look for a link, see ButtonLink */
export function buttonClassName(variant: ButtonVariant = "primary", size: ButtonSize = "md"): string {
  return `${baseStyles} ${variantStyles[variant]} ${linkHover[variant]} ${sizeStyles[size]}`;
}
