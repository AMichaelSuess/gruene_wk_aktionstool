import { getLocale } from "next-intl/server";
import { getPageSettings } from "@/lib/page-settings";
import ImprintDe from "./imprint-de";
import ImprintEn from "./imprint-en";

const TEXTS = { de: ImprintDe, en: ImprintEn };

export default async function ImprintPage() {
  const Text = TEXTS[await getLocale()];
  return <Text chapter={await getPageSettings()} />;
}
