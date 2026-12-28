import { useMemo } from "react";
import { useChapter } from "@/components/ChapterProvider";
import { errorTexts } from "@/lib/error-text";

/** German error texts with the words of the chapter ("Wahlkreis" or "Stadtbezirk") */
export function useErrorText() {
  const { districtType, showDistrictNumbers } = useChapter();
  return useMemo(() => errorTexts({ districtType, showDistrictNumbers }), [districtType, showDistrictNumbers]);
}
