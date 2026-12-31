"use client";

import { formatDate } from "@/lib/dates";
import Badge from "@/components/ui/Badge";
import { useLabels } from "@/components/useLabels";
import { useLocale, useTranslations } from "next-intl";
import type { ActionStatus } from "@prisma/client";
import Card from "@/components/ui/Card";
import Checkbox from "@/components/ui/Checkbox";

interface ActionCardProps {
  action: {
    id: string;
    title: string;
    description?: string | null;
    date: string;
    startTime: string;
    endTime: string;
    address: string;
    district: { number: number; name: string } | null;
    category: string;
    contactName: string;
    maxParticipants: number | null;
    status: ActionStatus;
    _count: { signups: number };
  };
  selected: boolean;
  onToggle: (id: string) => void;
}

export default function ActionCard({ action, selected, onToggle }: ActionCardProps) {
  const { categoryLabel, formatDistrictWithLabel } = useLabels();
  const locale = useLocale();
  const status = useTranslations("enums.actionStatus");
  const common = useTranslations("common");
  const t = useTranslations("public.card");
  const isFull =
    action.maxParticipants !== null &&
    action._count.signups >= action.maxParticipants;

  return (
    <Card
      size="sm"
      interactive={!isFull}
      selected={selected}
      className={isFull ? "opacity-60 cursor-not-allowed" : ""}
      onClick={() => !isFull && onToggle(action.id)}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <h3 className="min-w-0 break-words hyphens-auto font-headline font-bold text-primary text-xl leading-tight case-ui tracking-ui">
          {action.title}
        </h3>
        <div className="flex items-center gap-2 shrink-0">
          {action.status === "CHANGED" && (
            <Badge variant="warning">{status("CHANGED")}</Badge>
          )}
          {action.status === "CANCELLED" && (
            <Badge variant="danger">{status("CANCELLED")}</Badge>
          )}
          {/* A click on it must not reach the card, which would undo it */}
          <span className="flex" onClick={(e) => e.stopPropagation()}>
            <Checkbox
              size="lg"
              aria-label={action.title}
              checked={selected}
              disabled={isFull}
              onChange={() => onToggle(action.id)}
            />
          </span>
        </div>
      </div>

      {action.description && (
        // Plain text, line breaks are kept (no Markdown/HTML, see CSP D-04)
        <p className="mb-3 text-base text-ink whitespace-pre-line break-words">
          {action.description}
        </p>
      )}

      <div className="space-y-1 text-base text-ink">
        <p>
          📅{" "}
          <span className="font-bold">
            {formatDate(locale, action.date, "weekdayAndDay")}
          </span>{" "}
          · {common("timeRange", { start: action.startTime, end: action.endTime })}
        </p>
        <p>📍 {action.address}</p>
        <div className="flex items-center justify-between mt-3 mb-1">
          <span className="text-base font-medium">
            👋 {action.contactName}
          </span>
        </div>
        <div className="pt-2 border-t-ui border-line flex flex-wrap items-center gap-2">
          <Badge variant="ink" className="whitespace-normal">{formatDistrictWithLabel(action.district)}</Badge>
          {action.category && (
            <Badge variant="info">{categoryLabel(action.category)}</Badge>
          )}
        </div>
        <div className="flex items-center justify-between mt-1">
          <span className="text-sm text-gray-600 font-medium">
            {action.maxParticipants
              ? t("signupsOfPlaces", { count: action._count.signups, places: action.maxParticipants })
              : t("signups", { count: action._count.signups })}
          </span>
          {isFull && (
            <Badge variant="danger">{t("full")}</Badge>
          )}
        </div>
      </div>
    </Card>
  );
}
