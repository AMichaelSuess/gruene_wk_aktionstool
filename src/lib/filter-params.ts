import type { FilterState } from "@/components/FilterBar";

/** Hoechstens so viele geteilte Aktionen in einem Link (haelt URL und Datenbankabfrage klein). */
export const MAX_SHARED_ACTIONS = 20;

/**
 * Aktions-IDs aus einem Parameter wie "id1,id2". Unpassende Werte fallen weg,
 * damit ein kaputter Link nicht zu einem Fehler fuehrt.
 */
export function parseActionIds(value: string | null): string[] {
  if (!value) return [];
  const ids = value.split(",").filter((id) => /^[A-Za-z0-9_-]{1,40}$/.test(id));
  return [...new Set(ids)].slice(0, MAX_SHARED_ACTIONS);
}

/**
 * Erzeugt die Query-Parameter aus dem Filterzustand.
 * Wird sowohl fuer die URL (teilbare Links) als auch fuer den API-Fetch genutzt,
 * damit beide nicht auseinanderdriften.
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
 * Liest den Filterzustand aus der URL, Gegenstueck zu buildFilterParams.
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
 * Pfad zum Teilen ausgewaehlter Aktionen: die Startseite mit dem Filter
 * "Mit dir geteilt". Kommas bleiben lesbar (die IDs brauchen keine Kodierung).
 */
export function sharePath(actionIds: string[]): string {
  return `/?actions=${parseActionIds(actionIds.join(",")).join(",")}`;
}
