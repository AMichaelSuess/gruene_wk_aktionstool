"use client";

import { useTranslations } from "next-intl";
import { Toaster as SonnerToaster, toast as sonnerToast } from "sonner";
import { useEffect, type ReactNode, type RefObject } from "react";
import { SignalIcon, signalIcons } from "./signals";

// Short feedback after operations in lists (delete, cancel, import) and after
// saving a form or a setting.
// Errors in forms stay at the form, not as a toast.
//
// Errors and notices stay longer than success messages, so slower
// readers catch them too; every message has an "X".
const DURATION_SHORT = 5000;
const DURATION_LONG = 10000;

type ToastOptions = { description?: ReactNode };

export const toast = {
  success: (message: ReactNode, options?: ToastOptions) =>
    sonnerToast.success(message, { duration: DURATION_SHORT, ...options }),
  info: (message: ReactNode, options?: ToastOptions) =>
    sonnerToast.info(message, { duration: DURATION_LONG, ...options }),
  warning: (message: ReactNode, options?: ToastOptions) =>
    sonnerToast.warning(message, { duration: DURATION_LONG, ...options }),
  error: (message: ReactNode, options?: ToastOptions) =>
    sonnerToast.error(message, { duration: DURATION_LONG, ...options }),
};

// Bars that stick to the bottom of the screen (e.g. the selection bar in the
// dashboard) push the toasts up via --toast-lift while they are visible.
// Otherwise the messages ended up under the bar.
export function useToastLift(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--toast-lift", `${el.offsetHeight}px`);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--toast-lift");
    };
  }, [ref, active]);
}

const icons = {
  success: signalIcons.success,
  error: signalIcons.danger,
  warning: signalIcons.warning,
  info: signalIcons.info,
  close: (
    <SignalIcon>
      <path d="M7 7l10 10M17 7L7 17" />
    </SignalIcon>
  ),
};

// Signal color as a band on the left with the icon in it. Light signal colors
// (warning) carry a dark icon, dark ones a white one.
// No ::before/::after: sonner uses those itself for the hover gap.
const signal = {
  success: "[&_[data-icon]]:bg-success [&_[data-icon]]:text-white",
  error: "[&_[data-icon]]:bg-danger [&_[data-icon]]:text-white",
  warning: "[&_[data-icon]]:bg-warning [&_[data-icon]]:text-ink",
  info: "[&_[data-icon]]:bg-info [&_[data-icon]]:text-white",
};

export default function Toaster() {
  const t = useTranslations("common");
  return (
    <SonnerToaster
      position="bottom-right"
      offset={{ bottom: "calc(24px + var(--toast-lift, 0px))" }}
      mobileOffset={{ bottom: "calc(16px + var(--toast-lift, 0px))" }}
      visibleToasts={4}
      closeButton
      icons={icons}
      containerAriaLabel={t("notifications")}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: t("closeNotification"),
        classNames: {
          // sonner sets its own font on the container, hence font-sans
          toast:
            "relative flex w-full items-stretch overflow-hidden rounded-card border-ui border-line bg-white font-sans text-ink shadow-ui-lg",
          icon: "flex w-12 shrink-0 items-center justify-center",
          content: "flex min-w-0 flex-col justify-center gap-0.5 py-3 pl-4 pr-11",
          title: "text-sm font-bold leading-snug",
          description: "text-sm leading-snug text-ink/80",
          closeButton:
            "absolute right-2 top-2 flex size-8 items-center justify-center rounded-button text-ink/70 transition-colors hover:bg-muted hover:text-ink focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus",
          ...signal,
        },
      }}
    />
  );
}
