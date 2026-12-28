"use client";

import { format } from "date-fns/format";
import { de } from "date-fns/locale/de";
import Badge from "@/components/ui/Badge";
import { useLabels } from "@/components/useLabels";
import { useTranslations } from "next-intl";
import type { ActionStatus } from "@prisma/client";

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
  const status = useTranslations("enums.actionStatus");
  const common = useTranslations("common");
  const t = useTranslations("public.card");
  const date = new Date(action.date);
  const isFull =
    action.maxParticipants !== null &&
    action._count.signups >= action.maxParticipants;

  return (
    <div
      className={`bg-white rounded-card border-ui transition-all cursor-pointer ${
        selected
          ? "border-primary shadow-ui-selected"
          : "border-line shadow-ui hover:border-line-strong hover:shadow-ui-sm hover:press-sm"
      } ${isFull ? "opacity-60 cursor-not-allowed" : ""}`}
      onClick={() => !isFull && onToggle(action.id)}
    >
      <div className="p-4">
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
            {/* Square brutalist checkbox */}
            <div
              className={`w-6 h-6 border-ui flex items-center justify-center shrink-0 transition-colors ${
                selected
                  ? "bg-primary border-primary"
                  : "bg-white border-line-strong"
              } ${isFull ? "opacity-50" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                if (!isFull) onToggle(action.id);
              }}
              role="checkbox"
              aria-checked={selected}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  if (!isFull) onToggle(action.id);
                }
              }}
            >
              {selected && (
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  <path strokeLinecap="square" strokeLinejoin="miter" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>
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
              {format(date, "EEEE, d. MMMM", { locale: de })}
            </span>{" "}
            · {common("timeRange", { start: action.startTime, end: action.endTime })}
          </p>
          <p>📍 {action.address}</p>
          <div className="flex items-center justify-between mt-3 mb-1">
            <span className="text-base font-medium">
              👋 {action.contactName}
            </span>
          </div>
          <div className="pt-2 border-t border-gray-200 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold case-ui tracking-ui rounded-badge bg-ink text-white px-2 py-0.5 inline-block">
              {formatDistrictWithLabel(action.district)}
            </span>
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
      </div>
    </div>
  );
}
