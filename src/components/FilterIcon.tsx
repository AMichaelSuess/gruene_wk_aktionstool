import type { CategoryValue } from "@/lib/categories";

// Line icons for filters and views. Like NavIcon they take on the text color, so they work in every theme

const paths = {
  calendar: <path d="M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18" />,
  clock: <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2" />,
  tag: <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM8 8v.01" />,
  pin: <path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12zM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" />,
  team: <path d="M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM2 21v-1a6 6 0 0 1 14 0v1M16 4a4 4 0 0 1 0 8M22 21v-1a6 6 0 0 0-4-5.7" />,
  // Crossed-out eye
  hide: <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 0 0 6 0 3 3 0 0 0-6 0M4 20 20 4" />,
  // Sun on the horizon
  morning: <path d="M2 19h20M7 19a5 5 0 0 1 10 0M12 5v4M4.5 11.5 6 13M19.5 11.5 18 13" />,
  daytime: <path d="M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5" />,
  evening: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />,
  door: <path d="M3 21h18M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M14 12v.01" />,
  flyer: <path d="M6 2h8l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM14 2v5h5M9 13h6M9 17h6" />,
  // Market stall
  stand: <path d="M4 3h16l2 6H2zM4 9v12M20 9v12M4 15h16" />,
  poster: <path d="M5 3h14v11H5zM12 14v8M9 7h6M9 10h4" />,
  talk: <path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />,
  // Star
  other: <path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.2-5.6-3-5.6 3 1.2-6.2L3 9.5l6.3-.8z" />,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6v.01M3 12v.01M3 18v.01" />,
  map: <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" />,
  write: <path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" />,
  sheet: <path d="M4 3h16v18H4zM4 9h16M4 15h16M10 9v12" />,
  search: <path d="M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM16.5 16.5 21 21" />,
};

export type FilterIconName = keyof typeof paths;
export const FILTER_ICONS = Object.keys(paths) as FilterIconName[];

/** Icon of each type of action */
export const CATEGORY_ICONS: Record<CategoryValue, FilterIconName> = {
  CANVASSING: "door",
  FLYERING: "flyer",
  INFO_STAND: "stand",
  POSTERING: "poster",
  DISCUSSION: "talk",
  OTHER: "other",
};

export default function FilterIcon({ name, className = "size-4" }: { name: FilterIconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
