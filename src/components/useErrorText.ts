import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useChapter } from "@/components/ChapterProvider";
import { errorTexts } from "@/lib/error-text";

/** Error texts in the language of the page, with the words of the chapter ("Wahlkreis" or "Stadtbezirk") */
export function useErrorText() {
  const t = useTranslations();
  const { districtType, showDistrictNumbers } = useChapter();
  return useMemo(() => errorTexts(t, { districtType, showDistrictNumbers }), [t, districtType, showDistrictNumbers]);
}
