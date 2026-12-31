import type { ReactNode } from "react";

/** What a message is about. Toaster and Notice show it with the same color and icon. */
export type Signal = "success" | "info" | "warning" | "danger";

export function SignalIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const signalIcons: Record<Signal, ReactNode> = {
  success: (
    <SignalIcon>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </SignalIcon>
  ),
  danger: (
    <SignalIcon>
      <path d="M6 6l12 12M18 6L6 18" />
    </SignalIcon>
  ),
  warning: (
    <SignalIcon>
      <path d="M12 5v9" />
      <path d="M12 19h.01" />
    </SignalIcon>
  ),
  info: (
    <SignalIcon>
      <path d="M12 11v8" />
      <path d="M12 5h.01" />
    </SignalIcon>
  ),
};
