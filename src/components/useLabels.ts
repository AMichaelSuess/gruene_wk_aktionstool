import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useChapter } from "@/components/ChapterProvider";
import { labels } from "@/lib/labels";

/** Names of categories, roles and districts, in the language of the page */
export function useLabels() {
  const t = useTranslations();
  const { districtType, showDistrictNumbers } = useChapter();
  return useMemo(() => labels(t, { districtType, showDistrictNumbers }), [t, districtType, showDistrictNumbers]);
}
