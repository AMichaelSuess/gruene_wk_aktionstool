import type { ReactNode } from "react";
import { signalIcons, type Signal } from "./signals";

interface NoticeProps {
  /** neutral: an explanation that needs no attention, without an icon */
  variant?: Signal | "neutral";
  title?: ReactNode;
  children?: ReactNode;
  /** "alert" or "status" when it appears after something the person did */
  role?: "alert" | "status";
  className?: string;
}

// Light signal colors carry a dark icon, like in the Toaster
const bandStyles: Record<Signal, string> = {
  success: "bg-success text-white",
  info: "bg-info text-white",
  warning: "bg-warning text-ink",
  danger: "bg-danger text-white",
};

/** A message that stays on the page. For the result of a click: `toast`, for the error of a form: FormError. */
export default function Notice({ variant = "neutral", title, children, role, className = "" }: NoticeProps) {
  return (
    <div
      role={role}
      className={`flex overflow-hidden rounded-card border-ui border-line text-ink ${variant === "neutral" ? "bg-muted" : "bg-white"} ${className}`}
    >
      {variant !== "neutral" && (
        <div className={`flex w-12 shrink-0 items-center justify-center ${bandStyles[variant]}`}>{signalIcons[variant]}</div>
      )}
      <div className="min-w-0 flex-1 space-y-1 p-4 text-sm">
        {title && <p className="text-base font-bold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
