import type { ReactNode } from "react";
import FilterIcon, { type FilterIconName } from "@/components/FilterIcon";

interface FilterRowProps {
  label: string;
  icon: FilterIconName;
  /** sm goes with Chips in sm */
  size?: "sm" | "md";
  children: ReactNode;
}

/** One row of filters: label with its icon on the left, above it on phones */
export default function FilterRow({ label, icon, size = "md", children }: FilterRowProps) {
  const small = size === "sm";
  return (
    <div role="group" aria-label={label} className={`flex flex-col sm:flex-row sm:items-baseline ${small ? "gap-1 sm:gap-3" : "gap-2 sm:gap-3"}`}>
      {/* The icon is out of the flow, so the text lines up with the chips */}
      <span className={`relative shrink-0 font-bold case-ui tracking-ui text-ink ${small ? "pl-5.5 text-xs sm:w-32" : "pl-9 text-sm sm:w-36"}`}>
        <span
          className={`absolute left-0 top-1/2 flex -translate-y-1/2 items-center justify-center text-primary ${small ? "" : "size-7 rounded-control bg-primary/10"}`}
        >
          <FilterIcon name={icon} />
        </span>
        {label}
      </span>
      <div className={`flex flex-wrap items-center ${small ? "gap-x-1 gap-y-1.5" : "gap-2"}`}>{children}</div>
    </div>
  );
}
