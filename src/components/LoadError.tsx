"use client";

import Button from "@/components/ui/Button";

/**
 * Stands in place of a list that could not be loaded. Not a toast: the
 * empty list below would otherwise look like "keine Aktionen".
 */
export default function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="bg-white rounded-card border-ui border-line p-8 text-center shadow-ui">
      <p className="font-headline font-bold text-lg case-ui tracking-ui">
        Die Aktionen konnten nicht geladen werden.
      </p>
      <p className="text-ink text-base mt-2">Bitte versuche es gleich noch einmal.</p>
      <Button className="mt-4" onClick={onRetry}>
        Nochmal versuchen
      </Button>
    </div>
  );
}
