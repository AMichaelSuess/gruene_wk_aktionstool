/**
 * Finds the district that a cell of an Excel file names. Files come in every
 * language and with the words of every type: a template may be older than a
 * changed setting. Only for the server, as it reads the texts of all languages.
 */
import type { DistrictType } from "@prisma/client";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import type { DistrictLabels } from "@/lib/labels";

/** The German words, also in the environment variables that set up a chapter */
export const GERMAN_DISTRICT_WORDS: Record<DistrictType, DistrictLabels> = de.enums.district;

/** The words of every type in every language */
export const ALL_DISTRICT_WORDS: DistrictLabels[] = [de, en].flatMap((texts) => Object.values(texts.enums.district));

interface DistrictDisplay {
  number: number;
  name: string;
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
  return ["alle", "all", ...ALL_DISTRICT_WORDS.map(({ all }) => normalize(all))].includes(normalize(value));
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
  const prefixes = [...new Set(ALL_DISTRICT_WORDS.flatMap(({ singular, short }) => [singular, short]))]
    .map((p) => regexEscape(normalize(p)))
    .join("|");
  const withoutLabel = text.replace(new RegExp(`^(${prefixes})\\.?\\s+`), "");

  const matches = byName(text) ?? byName(withoutLabel);
  if (matches) return matches;

  const number = withoutLabel.match(/^(\d+)(?=$|\s*[:–-])/);
  return number ? districts.find((dist) => dist.number === Number(number[1])) : undefined;
}
