import type { DistrictType } from "@prisma/client";

/**
 * Label for the area unit that actions are filtered by.
 * Default: "Wahlkreis" (Berlin-Mitte). For other elections e.g. "Stadtbezirk".
 *
 * NEXT_PUBLIC_DISTRICT_LABEL          – singular, e.g. "Stadtbezirk"
 * NEXT_PUBLIC_DISTRICT_LABEL_PLURAL   – plural (default: singular + "e")
 * NEXT_PUBLIC_DISTRICT_LABEL_SHORT    – short form for tight spots
 *                                       (default: "WK", or the singular when a custom one is set)
 * NEXT_PUBLIC_DISTRICT_NUMBERS        – "false" when the areas have no numbers
 *                                       (e.g. the city districts of Leipzig). The UI then shows
 *                                       only names; internally the number only sets the order.
 *
 * An action without a district applies to all areas ("Alle Stadtbezirke").
 */

export const DEFAULT_DISTRICT_LABEL = "Wahlkreis";

export interface DistrictLabels {
  singular: string;
  plural: string;
  short: string;
}

/** The words for each kind of area */
export const DISTRICT_WORDS: Record<DistrictType, DistrictLabels> = {
  ELECTORAL_DISTRICT: { singular: "Wahlkreis", plural: "Wahlkreise", short: "WK" },
  CITY_DISTRICT: { singular: "Stadtbezirk", plural: "Stadtbezirke", short: "Stadtbezirk" },
};

export function parseDistrictLabels(
  singular: string | undefined,
  plural: string | undefined,
  short: string | undefined,
): DistrictLabels {
  const custom = singular?.trim();
  if (!custom) {
    return {
      singular: DEFAULT_DISTRICT_LABEL,
      plural: plural?.trim() || "Wahlkreise",
      short: short?.trim() || "WK",
    };
  }
  return {
    singular: custom,
    plural: plural?.trim() || `${custom}e`,
    short: short?.trim() || custom,
  };
}

// NEXT_PUBLIC_* variables must be referenced literally so that Next.js inlines them
const labels = parseDistrictLabels(
  process.env.NEXT_PUBLIC_DISTRICT_LABEL || process.env.NEXT_PUBLIC_WAHLKREIS_LABEL,
  process.env.NEXT_PUBLIC_DISTRICT_LABEL_PLURAL || process.env.NEXT_PUBLIC_WAHLKREIS_LABEL_PLURAL,
  process.env.NEXT_PUBLIC_DISTRICT_LABEL_SHORT || process.env.NEXT_PUBLIC_WAHLKREIS_LABEL_SHORT,
);

export const DISTRICT_LABEL = labels.singular;
export const DISTRICT_LABEL_PLURAL = labels.plural;
export const DISTRICT_LABEL_SHORT = labels.short;
/** Shown for actions without a district, e.g. "Alle Stadtbezirke" */
export const ALL_DISTRICTS_LABEL = allDistrictsLabel(labels);
export const SHOW_DISTRICT_NUMBERS = parseShowNumbers(process.env.NEXT_PUBLIC_DISTRICT_NUMBERS || process.env.NEXT_PUBLIC_WAHLKREIS_NUMMERN);

export function parseShowNumbers(value: string | undefined): boolean {
  return !["false", "0", "nein", "no", "off"].includes(value?.trim().toLowerCase() ?? "");
}

/** Value of the option "Alle Stadtbezirke" in selects; the API gets null for it */
export const ALL_DISTRICTS_VALUE = "all";

/** Options for the select of an action: every district on its own, then "Alle Stadtbezirke" */
export function districtOptions(districts: (DistrictDisplay & { id: string })[]) {
  return [
    ...districts.map((dist) => ({ value: dist.id, label: formatDistrict(dist) })),
    { value: ALL_DISTRICTS_VALUE, label: ALL_DISTRICTS_LABEL },
  ];
}

/** Select → API: "all" becomes null, "" (nothing selected) stays "" and fails validation */
export function districtIdForApi(value: string): string | null {
  return value === ALL_DISTRICTS_VALUE ? null : value;
}

export function allDistrictsLabel(labels: DistrictLabels): string {
  return `Alle ${labels.plural}`;
}

interface DistrictDisplay {
  number: number;
  name: string;
}

/** "3: Ost", or just "Ost" when the areas have no numbers; without a district "Alle Stadtbezirke" */
export function formatDistrict(dist: DistrictDisplay | null, withNumber = SHOW_DISTRICT_NUMBERS): string {
  if (!dist) return ALL_DISTRICTS_LABEL;
  return withNumber ? `${dist.number}: ${dist.name}` : dist.name;
}

/** "WK 3: Charité, …" or "Stadtbezirk Ost"; without a district "Alle Stadtbezirke" */
export function formatDistrictWithLabel(
  dist: DistrictDisplay | null,
  label = DISTRICT_LABEL_SHORT,
  withNumber = SHOW_DISTRICT_NUMBERS,
): string {
  if (!dist) return ALL_DISTRICTS_LABEL;
  return `${label} ${formatDistrict(dist, withNumber)}`;
}

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function regexEscape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Does an Excel cell say "alle" or "Alle Stadtbezirke"? Then the action
 * applies to all districts.
 */
export function isAllDistricts(value: number | string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  const text = normalize(value);
  return [
    "alle",
    normalize(ALL_DISTRICTS_LABEL),
    normalize(allDistrictsLabel(parseDistrictLabels(undefined, undefined, undefined))),
  ].includes(text);
}

/**
 * Finds the district for an Excel cell. Allowed are the number ("3"), the
 * name ("Ost", case-insensitive) and the spellings of the UI and the
 * exports ("Stadtbezirk Ost", "WK 3", "3: Charité, …").
 */
export function findDistrict<T extends DistrictDisplay>(
  value: number | string | null | undefined,
  districts: T[],
): T | undefined {
  if (typeof value === "number") return districts.find((dist) => dist.number === value);

  const text = normalize(value ?? "");
  if (!text) return undefined;

  const byName = (t: string) => districts.find((dist) => normalize(dist.name) === t);
  const prefixes = [...new Set([DISTRICT_LABEL, DISTRICT_LABEL_SHORT, DEFAULT_DISTRICT_LABEL, "WK"])]
    .map((p) => regexEscape(normalize(p)))
    .join("|");
  const withoutLabel = text.replace(new RegExp(`^(${prefixes})\\.?\\s+`), "");

  const matches = byName(text) ?? byName(withoutLabel);
  if (matches) return matches;

  const number = withoutLabel.match(/^(\d+)(?=$|\s*[:–-])/);
  return number ? districts.find((dist) => dist.number === Number(number[1])) : undefined;
}
