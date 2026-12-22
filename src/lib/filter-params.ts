import type { FilterState } from "@/components/FilterBar";

/** At most this many shared actions in one link (keeps the URL and the database query small). */
export const MAX_SHARED_ACTIONS = 20;

/**
 * Action IDs from a parameter like "id1,id2". Values that don't fit are dropped,
 * so a broken link does not lead to an error.
 */
export function parseActionIds(value: string | null): string[] {
  if (!value) return [];
  const ids = value.split(",").filter((id) => /^[A-Za-z0-9_-]{1,40}$/.test(id));
  return [...new Set(ids)].slice(0, MAX_SHARED_ACTIONS);
}

/**
 * Builds the query parameters from the filter state.
 * Used both for the URL (shareable links) and for the API fetch,
 * so the two do not drift apart.
 */
export function buildFilterParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.sharedIds.length > 0) params.set("actions", filters.sharedIds.join(","));
  if (filters.date) params.set("from", filters.date);
  if (filters.dateTo) params.set("to", filters.dateTo);
  if (filters.timeOfDay.length > 0) params.set("timeOfDay", filters.timeOfDay.join(","));
  if (filters.districts.length > 0) params.set("district", filters.districts.join(","));
  if (filters.categories.length > 0) params.set("category", filters.categories.join(","));
  return params;
}

/** Values of shared links from before the English names */
const LEGACY_TIME_OF_DAY: Record<string, string> = { "vormittags": "morning", "tagsueber": "daytime", "abends": "evening" };

/**
 * Reads the filter state from the URL, counterpart to buildFilterParams.
 */
export function parseFilterParams(params: { get(name: string): string | null }): FilterState {
  const get = (name: string) => params.get(name) ?? "";
  const list = (name: string) => get(name).split(",").filter(Boolean);
  return {
    sharedIds: parseActionIds(params.get("actions")),
    date: get("from"),
    dateTo: get("to"),
    timeOfDay: list("timeOfDay").map((t) => LEGACY_TIME_OF_DAY[t] ?? t),
    districts: list("district").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    categories: list("category"),
  };
}

/**
 * Path for sharing selected actions: the home page with the filter
 * "Mit dir geteilt". Commas stay readable (the IDs need no encoding).
 */
export function sharePath(actionIds: string[]): string {
  return `/?actions=${parseActionIds(actionIds.join(",")).join(",")}`;
}
