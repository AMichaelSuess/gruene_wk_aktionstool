import type { FilterState } from "@/components/FilterBar";

/** Hoechstens so viele geteilte Aktionen in einem Link (haelt URL und Datenbankabfrage klein). */
export const MAX_GETEILTE_AKTIONEN = 20;

/**
 * Aktions-IDs aus einem Parameter wie "id1,id2". Unpassende Werte fallen weg,
 * damit ein kaputter Link nicht zu einem Fehler fuehrt.
 */
export function parseAktionIds(value: string | null): string[] {
  if (!value) return [];
  const ids = value.split(",").filter((id) => /^[A-Za-z0-9_-]{1,40}$/.test(id));
  return [...new Set(ids)].slice(0, MAX_GETEILTE_AKTIONEN);
}

/**
 * Erzeugt die Query-Parameter aus dem Filterzustand.
 * Wird sowohl fuer die URL (teilbare Links) als auch fuer den API-Fetch genutzt,
 * damit beide nicht auseinanderdriften.
 */
export function buildFilterParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.geteilt.length > 0) params.set("actions", filters.geteilt.join(","));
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
    geteilt: parseAktionIds(params.get("actions")),
    datum: get("from"),
    datumBis: get("to"),
    tageszeit: list("timeOfDay"),
    wahlkreise: list("district").map(Number).filter((n) => Number.isInteger(n) && n > 0),
    kategorien: list("category"),
  };
}

/**
 * Pfad zum Teilen ausgewaehlter Aktionen: die Startseite mit dem Filter
 * "Mit dir geteilt". Kommas bleiben lesbar (die IDs brauchen keine Kodierung).
 */
export function teilenPfad(aktionIds: string[]): string {
  return `/?actions=${parseAktionIds(aktionIds.join(",")).join(",")}`;
}
