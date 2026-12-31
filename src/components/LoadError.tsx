"use client";

import { useTranslations } from "next-intl";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";

/**
 * Stands in place of a list that could not be loaded. Not a toast: the
 * empty list below would otherwise look like "keine Aktionen".
 */
export default function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations();
  return (
    <EmptyState
      role="alert"
      title={t("shared.loadError.title")}
      text={t("shared.loadError.text")}
      action={<Button onClick={onRetry}>{t("common.retry")}</Button>}
    />
  );
}
