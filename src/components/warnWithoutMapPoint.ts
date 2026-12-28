import { toast } from "@/components/ui/Toaster";
import type { SavedAction } from "@/lib/api";

/**
 * Notice after saving an action whose address was not found. As a toast,
 * because the action is saved and the form is already gone. The search also
 * finds nothing while the service is down, hence the hint to try again.
 */
export function warnWithoutMapPoint(action: SavedAction) {
  if (action.latitude !== null && action.longitude !== null) return;
  toast.warning(`„${action.title}“ ist gespeichert, erscheint aber nicht auf der Karte.`, {
    description: `Die Adresse „${action.address}“ wurde nicht gefunden. Bitte prüfe die Schreibweise. Stimmt sie, speichere die Aktion später noch einmal.`,
  });
}
