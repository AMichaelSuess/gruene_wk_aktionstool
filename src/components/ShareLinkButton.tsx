"use client";

import Button from "@/components/ui/Button";
import { toast } from "@/components/ui/Toaster";
import { sharePath } from "@/lib/filter-params";

interface ShareLinkButtonProps {
  actionIds: string[];
  /** Titles of the actions for the text when sharing (WhatsApp, Signal, ...) */
  title?: string[];
  variant?: "secondary" | "outline";
  size?: "sm" | "md";
  className?: string;
}

function shareText(title: string[]): string {
  if (title.length === 1) return `Mach mit bei der Aktion „${title[0]}“!`;
  if (title.length > 1) return `Mach mit bei diesen Aktionen: ${title.join(", ")}`;
  return "Mach mit bei unseren Aktionen!";
}

/**
 * Shares a link to the home page that shows only the given actions and
 * preselects them. On devices with a touchscreen the device's share menu
 * opens, otherwise the link is copied.
 */
export default function ShareLinkButton({
  actionIds,
  title = [],
  variant = "secondary",
  size = "md",
  className = "",
}: ShareLinkButtonProps) {
  async function handleClick() {
    const url = new URL(sharePath(actionIds), window.location.origin).toString();

    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text: shareText(title), url });
        return;
      } catch (error) {
        // Aborted: do nothing. Other errors: copy the link instead
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link kopiert", {
        description: "Du kannst ihn jetzt weitergeben, zum Beispiel per E-Mail, WhatsApp oder Signal.",
      });
    } catch {
      // No access to the clipboard: show the link to copy by hand
      toast.error("Der Link konnte nicht kopiert werden.", { description: url });
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={handleClick}
      disabled={actionIds.length === 0}
    >
      Link teilen
    </Button>
  );
}
