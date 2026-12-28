"use client";

import { useState } from "react";
import { useChapter } from "@/components/ChapterProvider";
import { useLabels } from "@/components/useLabels";
import { themeConfig } from "@/lib/theme";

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

const TIMES_OF_DAY = [
  { value: "", label: "Alle" },
  { value: "morning", label: "Vormittags" },
  { value: "daytime", label: "Tagsüber" },
  { value: "evening", label: "Abends" },
];

export default function FilterBar({ filters, onFilterChange, districts }: FilterBarProps) {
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
    <button
      type="button"
      onClick={resetFilters}
      className="shrink-0 text-xs font-bold case-ui tracking-ui text-ink underline underline-offset-2 cursor-pointer hover:text-primary hover:decoration-2 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus"
    >
      Filter zurücksetzen
    </button>
  );

  // Only present while a shared link is active. Without IDs it can't be
  // switched on again, so the row disappears after deselecting.
  const sharedRow = filters.sharedIds.length > 0 && (
    <FilterRow label="Aktionen">
      <Chip active onClick={() => onFilterChange({ ...filters, sharedIds: [] })}>
        Mit dir geteilt <span aria-hidden="true">✕</span>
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
            <span>Filter {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}</span>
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
            <FilterRow label="Datum">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  type="date"
                  aria-label="Datum von"
                  value={filters.date}
                  onChange={(e) => onFilterChange({ ...filters, date: e.target.value })}
                  className={DATE_INPUT_CLASS}
                />
                <span className="text-ink font-bold" aria-hidden="true">–</span>
                <input
                  type="date"
                  aria-label="Datum bis"
                  value={filters.dateTo}
                  onChange={(e) => onFilterChange({ ...filters, dateTo: e.target.value })}
                  className={DATE_INPUT_CLASS}
                />
              </div>
            </FilterRow>

            <FilterRow label="Tageszeit">
              {TIMES_OF_DAY.map((tz) => (
                <Chip
                  key={tz.value}
                  active={
                    tz.value === ""
                      ? filters.timeOfDay.length === 0
                      : filters.timeOfDay.includes(tz.value)
                  }
                  onClick={() =>
                    tz.value === ""
                      ? onFilterChange({ ...filters, timeOfDay: [] })
                      : toggleTimeOfDay(tz.value)
                  }
                >
                  {tz.label}
                </Chip>
              ))}
            </FilterRow>

            <FilterRow label="Art">
              <Chip
                active={filters.categories.length === 0}
                onClick={() => onFilterChange({ ...filters, categories: [] })}
              >
                Alle
              </Chip>
              {categoryOptions.map((cat) => (
                <Chip
                  key={cat.value}
                  active={filters.categories.includes(cat.value)}
                  onClick={() => toggleCategory(cat.value)}
                >
                  {cat.label}
                </Chip>
              ))}
            </FilterRow>

            <FilterRow label={districtWords.short}>
              <Chip
                active={filters.districts.length === 0}
                onClick={() => onFilterChange({ ...filters, districts: [] })}
              >
                Alle
              </Chip>
              {districts.map((dist) => (
                <Chip
                  key={dist.number}
                  active={filters.districts.includes(dist.number)}
                  onClick={() => toggleDistrict(dist.number)}
                  // Number chips stay compact (long Berlin names); the name is in the tooltip
                  title={showDistrictNumbers ? dist.name : undefined}
                  compact={showDistrictNumbers}
                >
                  {showDistrictNumbers ? dist.number : dist.name}
                </Chip>
              ))}
            </FilterRow>
          </div>

          {/* Top right on large screens */}
          <div className="hidden lg:block">{resetLink}</div>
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

const DATE_INPUT_CLASS =
  "min-w-0 flex-1 sm:flex-none text-sm rounded-control border-ui border-line-strong bg-white px-2 py-1 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus";

// One filter row: label on the left, above it on phones
function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-3">
      <span className="text-xs font-bold case-ui tracking-ui text-ink shrink-0 sm:w-28">{label}</span>
      <div className="flex flex-wrap items-center gap-1">{children}</div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  title,
  compact = false,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  compact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`rounded-button text-xs font-bold border-ui transition-colors cursor-pointer focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus ${
        compact ? "w-7 h-7" : "px-2 py-1 case-ui tracking-ui"
      } ${
        active
          ? "bg-primary text-white border-line"
          : "bg-white text-ink border-line-strong hover:bg-hover-chip hover:text-hover-chip-ink"
      }`}
    >
      {children}
    </button>
  );
}

export type { FilterState };
export { EMPTY_FILTER };
