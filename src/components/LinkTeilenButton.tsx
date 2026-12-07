"use client";

import Button from "@/components/ui/Button";
import { toast } from "@/components/ui/Toaster";
import { teilenPfad } from "@/lib/filter-params";

interface LinkTeilenButtonProps {
  aktionIds: string[];
  /** Titel der Aktionen fuer den Text beim Teilen (WhatsApp, Signal, ...) */
  titel?: string[];
  variant?: "secondary" | "outline";
  size?: "sm" | "md";
  className?: string;
}

function teilenText(titel: string[]): string {
  if (titel.length === 1) return `Mach mit bei der Aktion „${titel[0]}“!`;
  if (titel.length > 1) return `Mach mit bei diesen Aktionen: ${titel.join(", ")}`;
  return "Mach mit bei unseren Aktionen!";
}

/**
 * Teilt einen Link auf die Startseite, der nur die gegebenen Aktionen zeigt
 * und sie vorauswaehlt. Auf Geraeten mit Touchscreen oeffnet sich das
 * Teilen-Menue des Geraets, sonst wird der Link kopiert.
 */
export default function LinkTeilenButton({
  aktionIds,
  titel = [],
  variant = "secondary",
  size = "md",
  className = "",
}: LinkTeilenButtonProps) {
  async function handleClick() {
    const url = new URL(teilenPfad(aktionIds), window.location.origin).toString();

    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text: teilenText(titel), url });
        return;
      } catch (error) {
        // Abgebrochen: nichts tun. Andere Fehler: Link stattdessen kopieren
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link kopiert", {
        description: "Du kannst ihn jetzt weitergeben, zum Beispiel per E-Mail, WhatsApp oder Signal.",
      });
    } catch {
      // Kein Zugriff auf die Zwischenablage: Link zum Abschreiben anzeigen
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
      disabled={aktionIds.length === 0}
    >
      Link teilen
    </Button>
  );
}
