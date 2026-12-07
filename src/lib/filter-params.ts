import type { FilterState } from "@/components/FilterBar";

/**
 * Erzeugt die Query-Parameter aus dem Filterzustand.
 * Wird sowohl fuer die URL (teilbare Links) als auch fuer den API-Fetch genutzt,
 * damit beide nicht auseinanderdriften.
 */
export function buildFilterParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.datum) params.set("from", filters.datum);
  if (filters.datumBis) params.set("to", filters.datumBis);
  if (filters.tageszeit.length > 0) params.set("timeOfDay", filters.tageszeit.join(","));
  if (filters.wahlkreise.length > 0) params.set("district", filters.wahlkreise.join(","));
  if (filters.kategorien.length > 0) params.set("category", filters.kategorien.join(","));
  return params;
}

/**
 * Liest den Filterzustand aus der URL, Gegenstueck zu buildFilterParams.
 */
export function parseFilterParams(params: { get(name: string): string | null }): FilterState {
  const get = (name: string) => params.get(name) ?? "";
  const list = (name: string) => get(name).split(",").filter(Boolean);
  return {
    datum: get("from"),
    datumBis: get("to"),
    tageszeit: list("timeOfDay"),
    wahlkreise: list("district").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    kategorien: list("category"),
  };
}
