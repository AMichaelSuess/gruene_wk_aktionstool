"use client";

import { useRef } from "react";
import { useTranslations } from "next-intl";
import FilterIcon from "@/components/FilterIcon";
import Card from "./Card";
import Input from "./Input";
import Select from "./Select";

interface ListFilterProps {
  search: { id: string; /** What it looks through, also the placeholder */ label: string; value: string; onChange: (value: string) => void };
  selects?: {
    id: string;
    label: string;
    /** Shown when nothing is chosen ("Alle Rollen"), value "" */
    all: string;
    options: { value: string; label: string }[];
    value: string;
    onChange: (value: string) => void;
  }[];
}

/** One bar with a search and dropdowns above a long list. Takes the same space however many options there are. */
export default function ListFilter({ search, selects = [] }: ListFilterProps) {
  const t = useTranslations("common");
  const field = useRef<HTMLInputElement>(null);
  return (
    <Card size="none" role="search" className="flex flex-col sm:flex-row">
      <div className="relative flex min-w-0 flex-1 items-center">
        <span className="pointer-events-none absolute left-3 flex size-9 items-center justify-center rounded-button bg-primary text-white">
          <FilterIcon name="search" className="size-5" />
        </span>
        <Input
          ref={field}
          bare
          id={search.id}
          type="search"
          className={`h-15 pl-15 ${search.value ? "pr-13" : "pr-3"}`}
          aria-label={search.label}
          placeholder={search.label}
          value={search.value}
          onChange={(e) => search.onChange(e.target.value)}
        />
        {search.value && (
          <button
            type="button"
            aria-label={t("clearSearch")}
            onClick={() => {
              search.onChange("");
              field.current?.focus();
            }}
            className="absolute right-1.5 flex size-11 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-accent focus:outline-none focus-visible:outline-[3px] focus-visible:-outline-offset-3 focus-visible:outline-focus"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        )}
      </div>
      {selects.map(({ id, label, all, options, value, onChange }) => (
        <div key={id} className={`relative border-t-ui border-line transition-colors sm:w-48 sm:border-t-0 sm:border-l-ui ${value ? "bg-accent" : "hover:bg-accent/30"}`}>
          <label htmlFor={id} className="pointer-events-none absolute left-4 top-2 text-xs font-bold text-ink case-ui tracking-ui">{label}</label>
          <Select bare id={id} className="h-15 pt-6 pl-4" placeholder={all} options={options} value={value} onChange={(e) => onChange(e.target.value)} />
        </div>
      ))}
    </Card>
  );
}
