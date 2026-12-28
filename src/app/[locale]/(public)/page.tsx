"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import dynamic from "next/dynamic";
import FilterBar, { EMPTY_FILTER, type FilterState } from "@/components/FilterBar";
import ActionCard from "@/components/ActionCard";
import SelectionBar from "@/components/SelectionBar";
import Button from "@/components/ui/Button";
import LoadError from "@/components/LoadError";
import { loadList } from "@/lib/load-list";
import type { District, PublicActionListItem } from "@/lib/api";
import { buildFilterParams, parseFilterParams } from "@/lib/filter-params";

function MapLoading() {
  const t = useTranslations("public.home");
  return (
    <div className="h-[500px] md:h-[600px] bg-gray-100 rounded-card border-ui border-line flex items-center justify-center text-ink font-bold case-ui tracking-ui">
      {t("mapLoading")}
    </div>
  );
}

const ActionMap = dynamic(() => import("@/components/ActionMap"), {
  ssr: false,
  loading: () => <MapLoading />,
});

// Logged-in users get the full action, which has every public field too
type Action = PublicActionListItem;

function ActionsPageInner() {
  const t = useTranslations("public");
  const searchParams = useSearchParams();
  const router = useRouter();
  const [actions, setActions] = useState<Action[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // Incrementing reloads the list ("Nochmal versuchen")
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [view, setView] = useState<"list" | "map">("list");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [actionTitles, setActionTitles] = useState<Map<string, string>>(new Map());
  const [filters, setFilters] = useState<FilterState>(() => parseFilterParams(searchParams));
  // Actions from a shared link are preselected on the first load
  const preselection = useRef(filters.sharedIds);

  // Only the shared link filters: then an empty list means the actions are over
  const onlyShared =
    filters.sharedIds.length > 0 && buildFilterParams({ ...filters, sharedIds: [] }).toString() === "";

  function handleFilterChange(newFilters: FilterState) {
    setFilters(newFilters);
    router.replace(`/?${buildFilterParams(newFilters)}`, { scroll: false });
  }

  useEffect(() => {
    // Without districts only this filter is missing, the list stays usable
    loadList<District>("/api/districts")
      .then(setDistricts)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = buildFilterParams(filters);
    params.set("public", "true");
    // Discard responses to older filters when a new filter has already been applied
    let current = true;
    loadList<Action>(`/api/actions?${params}`)
      .then((data) => {
        if (!current) return;
        setActions(data);
        setLoadError(false);
        if (preselection.current.length > 0) {
          // Only what still takes place and is not full
          const ids = data
            .filter((a) => preselection.current.includes(a.id))
            .filter((a) => a.maxParticipants === null || a._count.signups < a.maxParticipants)
            .map((a) => a.id);
          preselection.current = [];
          if (ids.length > 0) setSelectedIds(new Set(ids));
        }
        setActionTitles((prev) => {
          const next = new Map(prev);
          for (const a of data) next.set(a.id, a.title);
          return next;
        });
        setLoading(false);
      })
      .catch(() => {
        if (!current) return;
        setLoadError(true);
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [filters, loadAttempt]);

  function handleRetry() {
    setLoading(true);
    setLoadAttempt((n) => n + 1);
  }

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  return (
    <div className={selectedIds.size > 0 ? "pb-24" : ""}>
      <FilterBar filters={filters} onFilterChange={handleFilterChange} districts={districts} />

      <div className="max-w-7xl mx-auto px-4 py-4">
        {/* View toggle */}
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-headline text-xl md:text-3xl font-bold text-primary case-ui">
            {t("home.title")}
          </h1>
          <div className="flex overflow-hidden rounded-button border-ui border-line">
            <button
              onClick={() => setView("list")}
              className={`px-4 py-2 text-sm font-bold case-ui tracking-ui min-h-[44px] transition-colors focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
                view === "list"
                  ? "bg-primary text-white"
                  : "bg-white text-ink hover:bg-hover-chip hover:text-hover-chip-ink"
              }`}
            >
              {t("home.list")}
            </button>
            <button
              onClick={() => setView("map")}
              className={`px-4 py-2 text-sm font-bold case-ui tracking-ui min-h-[44px] transition-colors border-l-ui border-line focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
                view === "map"
                  ? "bg-primary text-white"
                  : "bg-white text-ink hover:bg-hover-chip hover:text-hover-chip-ink"
              }`}
            >
              {t("home.map")}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64 text-ink font-bold case-ui tracking-ui">
            {t("signup.loadingActions")}
          </div>
        ) : loadError ? (
          <LoadError onRetry={handleRetry} />
        ) : actions.length === 0 && onlyShared ? (
          <div className="bg-white rounded-card border-ui border-line p-8 text-center shadow-ui">
            <p className="font-headline font-bold text-lg case-ui tracking-ui">
              {t("home.sharedOver", { count: filters.sharedIds.length })}
            </p>
            <Button className="mt-4" onClick={() => handleFilterChange(EMPTY_FILTER)}>
              {t("home.showAll")}
            </Button>
          </div>
        ) : actions.length === 0 ? (
          <div className="bg-white rounded-card border-ui border-line p-8 text-center shadow-ui">
            <p className="font-headline font-bold text-lg case-ui tracking-ui">
              {t("home.none")}
            </p>
            <p className="text-gray-600 text-base mt-2">
              {t("home.noneHint")}
            </p>
          </div>
        ) : view === "list" ? (
          <div className="space-y-3">
            {selectedIds.size === 0 && (
              <p className="text-base text-gray-500">
                {t("home.selectHint")}
              </p>
            )}
            {actions.map((action) => (
              <ActionCard
                key={action.id}
                action={action}
                selected={selectedIds.has(action.id)}
                onToggle={toggleSelection}
              />
            ))}
          </div>
        ) : (
          <ActionMap actions={actions} onSelect={toggleSelection} />
        )}
      </div>

      <SelectionBar
        selectedIds={Array.from(selectedIds)}
        actionTitles={actionTitles}
      />
    </div>
  );
}

export default function ActionsPage() {
  return (
    <Suspense>
      <ActionsPageInner />
    </Suspense>
  );
}
