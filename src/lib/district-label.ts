import type { DistrictType } from "@prisma/client";
import type { DistrictStyle } from "@/lib/chapter";

/**
 * Words for the area unit that actions are filtered by, e.g. "Wahlkreis" or
 * "Stadtbezirk". The settings of the chapter decide which one, and whether the
 * areas have numbers. Without numbers the UI shows only names; internally the
 * number only sets the order.
 *
 * An action without a district applies to all areas ("Alle Stadtbezirke").
 */
export interface DistrictLabels {
  singular: string;
  plural: string;
  /** For tight spots */
  short: string;
}

export const DISTRICT_WORDS: Record<DistrictType, DistrictLabels> = {
  ELECTORAL_DISTRICT: { singular: "Wahlkreis", plural: "Wahlkreise", short: "WK" },
  CITY_DISTRICT: { singular: "Stadtbezirk", plural: "Stadtbezirke", short: "Stadtbezirk" },
};

export function districtWords(chapter: Pick<DistrictStyle, "districtType">): DistrictLabels {
  return DISTRICT_WORDS[chapter.districtType];
}

/** Shown for actions without a district, e.g. "Alle Stadtbezirke" */
export function allDistrictsLabel(chapter: Pick<DistrictStyle, "districtType">): string {
  return `Alle ${districtWords(chapter).plural}`;
}

/** Value of the option "Alle Stadtbezirke" in selects; the API gets null for it */
export const ALL_DISTRICTS_VALUE = "all";

/** Options for the select of an action: every district on its own, then "Alle Stadtbezirke" */
export function districtOptions(chapter: DistrictStyle, districts: (DistrictDisplay & { id: string })[]) {
  return [
    ...districts.map((dist) => ({ value: dist.id, label: formatDistrict(chapter, dist) })),
    { value: ALL_DISTRICTS_VALUE, label: allDistrictsLabel(chapter) },
  ];
}

/** Select → API: "all" becomes null, "" (nothing selected) stays "" and fails validation */
export function districtIdForApi(value: string): string | null {
  return value === ALL_DISTRICTS_VALUE ? null : value;
}

interface DistrictDisplay {
  number: number;
  name: string;
}

/** "3: Ost", or just "Ost" when the areas have no numbers; without a district "Alle Stadtbezirke" */
export function formatDistrict(chapter: DistrictStyle, dist: DistrictDisplay | null): string {
  if (!dist) return allDistrictsLabel(chapter);
  return chapter.showDistrictNumbers ? `${dist.number}: ${dist.name}` : dist.name;
}

/** "WK 3: Charité, …" or "Stadtbezirk Ost"; without a district "Alle Stadtbezirke" */
export function formatDistrictWithLabel(
  chapter: DistrictStyle,
  dist: DistrictDisplay | null,
  form: "singular" | "short" = "short"
): string {
  if (!dist) return allDistrictsLabel(chapter);
  return `${districtWords(chapter)[form]} ${formatDistrict(chapter, dist)}`;
}

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function regexEscape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// The import understands the words of every type: a file may come from a
// template that was downloaded before the setting was changed
const ALL_WORDS = Object.values(DISTRICT_WORDS);

/**
 * Does an Excel cell say "alle" or "Alle Stadtbezirke"? Then the action
 * applies to all districts.
 */
export function isAllDistricts(value: number | string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  return ["alle", ...ALL_WORDS.map(({ plural }) => normalize(`Alle ${plural}`))].includes(normalize(value));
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
  const prefixes = [...new Set(ALL_WORDS.flatMap(({ singular, short }) => [singular, short]))]
    .map((p) => regexEscape(normalize(p)))
    .join("|");
  const withoutLabel = text.replace(new RegExp(`^(${prefixes})\\.?\\s+`), "");

  const matches = byName(text) ?? byName(withoutLabel);
  if (matches) return matches;

  const number = withoutLabel.match(/^(\d+)(?=$|\s*[:–-])/);
  return number ? districts.find((dist) => dist.number === Number(number[1])) : undefined;
}
