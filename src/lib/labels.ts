/**
 * Names of categories, roles and districts in the UI, in the language of `t`
 * and with the words of the chapter. Components get them from useLabels(),
 * server code calls labels(translator(locale), chapter).
 *
 * Shared with the browser: src/lib/district-match.ts reads what people write
 * into an Excel file.
 */
import type { Role } from "@prisma/client";
import type { Translate } from "@/i18n/messages";
import { CATEGORY_VALUES, isCategoryValue } from "@/lib/categories";
import type { DistrictStyle } from "@/lib/chapter";
import { isKnownRole, isPlatformAdmin } from "@/lib/roles";

/**
 * Words for the area unit that actions are filtered by, e.g. "Wahlkreis" or
 * "Stadtbezirk". The settings of the chapter decide which one, and whether the
 * areas have numbers. Without numbers the UI shows only names; internally the
 * number only sets the order.
 */
export interface DistrictLabels {
  singular: string;
  plural: string;
  /** For tight spots */
  short: string;
  /** Shown for actions without a district: they apply to every area */
  all: string;
}

interface DistrictDisplay {
  number: number;
  name: string;
}

/** Value of the option "Alle Stadtbezirke" in selects; the API gets null for it */
export const ALL_DISTRICTS_VALUE = "all";

/** Select → API: "all" becomes null, "" (nothing selected) stays "" and fails validation */
export function districtIdForApi(value: string): string | null {
  return value === ALL_DISTRICTS_VALUE ? null : value;
}

export function districtWords(t: Translate, { districtType }: Pick<DistrictStyle, "districtType">): DistrictLabels {
  return {
    singular: t(`enums.district.${districtType}.singular`),
    plural: t(`enums.district.${districtType}.plural`),
    short: t(`enums.district.${districtType}.short`),
    all: t(`enums.district.${districtType}.all`),
  };
}

export function labels(t: Translate, chapter: DistrictStyle) {
  const words = districtWords(t, chapter);

  /** "3: Ost", or just "Ost" when the areas have no numbers; without a district "Alle Stadtbezirke" */
  function formatDistrict(dist: DistrictDisplay | null): string {
    if (!dist) return words.all;
    return chapter.showDistrictNumbers ? `${dist.number}: ${dist.name}` : dist.name;
  }

  return {
    districtWords: words,
    formatDistrict,

    /** "WK 3: Charité, …" or "Stadtbezirk Ost"; without a district "Alle Stadtbezirke" */
    formatDistrictWithLabel: (dist: DistrictDisplay | null, form: "singular" | "short" = "short"): string =>
      dist ? `${words[form]} ${formatDistrict(dist)}` : words.all,

    /** Options for the select of an action: every district on its own, then "Alle Stadtbezirke" */
    districtOptions: (districts: (DistrictDisplay & { id: string })[]) => [
      ...districts.map((dist) => ({ value: dist.id, label: formatDistrict(dist) })),
      { value: ALL_DISTRICTS_VALUE, label: words.all },
    ],

    /** All categories in display order */
    categoryOptions: CATEGORY_VALUES.map((value) => ({ value, label: t(`enums.category.${value}`) })),

    /** An unknown value (from an Excel file) is shown as it is */
    categoryLabel: (value: string | null | undefined): string =>
      isCategoryValue(value) ? t(`enums.category.${value}`) : (value ?? ""),

    /** The role in the UI; names a platform admin as such where `platformAdmin` is known */
    roleLabel: (user: { role: Role; platformAdmin?: boolean }): string => {
      if (isPlatformAdmin(user)) return t("enums.role.PLATFORM_ADMIN");
      return isKnownRole(user.role) ? t(`enums.role.${user.role}`) : "";
    },
  };
}
