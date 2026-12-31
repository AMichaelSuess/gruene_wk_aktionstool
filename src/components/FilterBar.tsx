"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useChapter } from "@/components/ChapterProvider";
import { useLabels } from "@/components/useLabels";
import { themeConfig } from "@/lib/theme";
import { CATEGORY_ICONS } from "@/components/FilterIcon";
import Chip from "@/components/ui/Chip";
import FilterRow from "@/components/ui/FilterRow";
import Input from "@/components/ui/Input";
import TextButton from "@/components/ui/TextButton";

interface FilterState {
  /** IDs from a shared link ("Mit dir geteilt"); empty when no link was shared */
  sharedIds: string[];
  date: string;
  dateTo: string;
  timeOfDay: string[];
  districts: number[];
  categories: string[];
}

interface FilterBarProps {
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
  districts: { number: number; name: string }[];
}

const TIMES_OF_DAY = ["morning", "daytime", "evening"] as const;

export default function FilterBar({ filters, onFilterChange, districts }: FilterBarProps) {
  const t = useTranslations("public.filter");
  const chapter = useChapter();
  const { categoryOptions, districtWords } = useLabels();
  const { showDistrictNumbers } = chapter;
  const [expanded, setExpanded] = useState(false);

  function toggleDistrict(number: number) {
    const current = filters.districts;
    const next = current.includes(number)
      ? current.filter((n) => n !== number)
      : [...current, number];
    onFilterChange({ ...filters, districts: next });
  }

  function toggleTimeOfDay(value: string) {
    const current = filters.timeOfDay;
    const next = current.includes(value)
      ? current.filter((t) => t !== value)
      : [...current, value];
    onFilterChange({ ...filters, timeOfDay: next });
  }

  function toggleCategory(value: string) {
    const current = filters.categories;
    const next = current.includes(value)
      ? current.filter((k) => k !== value)
      : [...current, value];
    onFilterChange({ ...filters, categories: next });
  }

  // The date counts as one filter, whether start, end or both are set
  const activeFilterCount =
    (filters.sharedIds.length > 0 ? 1 : 0) +
    (filters.date || filters.dateTo ? 1 : 0) +
    (filters.timeOfDay.length > 0 ? 1 : 0) +
    (filters.districts.length > 0 ? 1 : 0) +
    (filters.categories.length > 0 ? 1 : 0);

  function resetFilters() {
    onFilterChange(EMPTY_FILTER);
  }

  const resetLink = activeFilterCount > 0 && (
    <TextButton onClick={resetFilters}>
      {t("reset")}
    </TextButton>
  );

  // Only present while a shared link is active. Without IDs it can't be
  // switched on again, so the row disappears after deselecting.
  const sharedRow = filters.sharedIds.length > 0 && (
    <FilterRow size="sm" icon="flyer" label={t("actions")}>
      <Chip size="sm" active onClick={() => onFilterChange({ ...filters, sharedIds: [] })}>
        {t("shared")}
      </Chip>
    </FilterRow>
  );

  // With a campaign hero, the home page has no sticky header above it
  return (
    <div className={`bg-white border-b-ui border-line sticky z-40 ${themeConfig(chapter.theme).hero ? "top-(--env-bar)" : "top-[calc(52px_+_var(--env-bar))]"}`}>
      <div className="max-w-7xl mx-auto px-4">
        {/* Header row on phone and tablet: expand/collapse, reset also when collapsed */}
        <div className="lg:hidden flex items-center gap-4">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            aria-controls="filter-content"
            className="flex-1 py-3 flex items-center justify-between text-sm font-bold case-ui tracking-ui text-ink cursor-pointer focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
          >
            <span>{t("title")} {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}</span>
            <span className="text-xs" aria-hidden="true">{expanded ? "▲" : "▼"}</span>
          </button>
          {resetLink}
        </div>

        {/* Visible on phone and tablet even when collapsed, otherwise the list looks incomplete */}
        {sharedRow && <div className="lg:hidden pb-3">{sharedRow}</div>}

        <div
          id="filter-content"
          className={`${expanded ? "flex" : "hidden"} lg:flex items-start gap-4 pb-3 lg:pt-3`}
        >
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-2">
            {sharedRow && <div className="hidden lg:block">{sharedRow}</div>}
            <FilterRow size="sm" icon="calendar" label={t("date")}>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Input
                  type="date"
                  aria-label={t("dateFrom")}
                  value={filters.date}
                  onChange={(e) => onFilterChange({ ...filters, date: e.target.value })}
                  compact
                />
                <span className="text-ink font-bold" aria-hidden="true">–</span>
                <Input
                  type="date"
                  aria-label={t("dateTo")}
                  value={filters.dateTo}
                  onChange={(e) => onFilterChange({ ...filters, dateTo: e.target.value })}
                  compact
                />
              </div>
            </FilterRow>

            <FilterRow size="sm" icon="clock" label={t("timeOfDay")}>
              <Chip
                size="sm"
                all
                active={filters.timeOfDay.length === 0}
                onClick={() => onFilterChange({ ...filters, timeOfDay: [] })}
              >
                {t("all")}
              </Chip>
              {TIMES_OF_DAY.map((time) => (
                <Chip key={time} size="sm" icon={time} active={filters.timeOfDay.includes(time)} onClick={() => toggleTimeOfDay(time)}>
                  {t(time)}
                </Chip>
              ))}
            </FilterRow>

            <FilterRow size="sm" icon="tag" label={t("type")}>
              <Chip
                size="sm"
                all
                active={filters.categories.length === 0}
                onClick={() => onFilterChange({ ...filters, categories: [] })}
              >
                {t("all")}
              </Chip>
              {categoryOptions.map((cat) => (
                <Chip
                  key={cat.value}
                  size="sm"
                  icon={CATEGORY_ICONS[cat.value]}
                  active={filters.categories.includes(cat.value)}
                  onClick={() => toggleCategory(cat.value)}
                >
                  {cat.label}
                </Chip>
              ))}
            </FilterRow>

            <FilterRow size="sm" icon="pin" label={districtWords.short}>
              <Chip
                size="sm"
                all
                active={filters.districts.length === 0}
                onClick={() => onFilterChange({ ...filters, districts: [] })}
              >
                {t("all")}
              </Chip>
              {districts.map((dist) => (
                <Chip
                  key={dist.number}
                  size="sm"
                  active={filters.districts.includes(dist.number)}
                  onClick={() => toggleDistrict(dist.number)}
                  // Number chips stay compact (long Berlin names); the name is in the tooltip
                  title={showDistrictNumbers ? dist.name : undefined}
                >
                  {showDistrictNumbers ? dist.number : dist.name}
                </Chip>
              ))}
            </FilterRow>
          </div>

          {/* Top right on large screens. Keeps its space when it is hidden: the chips would
              otherwise get less room with the first filter, wrap, and move the whole bar */}
          <div className={`hidden lg:block ${activeFilterCount > 0 ? "" : "invisible"}`}>
            <TextButton onClick={resetFilters}>{t("reset")}</TextButton>
          </div>
        </div>
      </div>
    </div>
  );
}

const EMPTY_FILTER: FilterState = {
  sharedIds: [],
  date: "",
  dateTo: "",
  timeOfDay: [],
  districts: [],
  categories: [],
};

export type { FilterState };
export { EMPTY_FILTER };
