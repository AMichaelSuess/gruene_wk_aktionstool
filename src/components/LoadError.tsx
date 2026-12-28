"use client";

import { useTranslations } from "next-intl";
import Button from "@/components/ui/Button";

/**
 * Stands in place of a list that could not be loaded. Not a toast: the
 * empty list below would otherwise look like "keine Aktionen".
 */
export default function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations();
  return (
    <div role="alert" className="bg-white rounded-card border-ui border-line p-8 text-center shadow-ui">
      <p className="font-headline font-bold text-lg case-ui tracking-ui">
        {t("shared.loadError.title")}
      </p>
      <p className="text-ink text-base mt-2">{t("shared.loadError.text")}</p>
      <Button className="mt-4" onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </div>
  );
}
