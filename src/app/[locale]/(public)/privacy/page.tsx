import { getLocale } from "next-intl/server";
import { formatDate } from "@/lib/dates";
import { getPageSettings } from "@/lib/page-settings";
import { emailProviderOf, platformConfig } from "@/lib/platform-config";
import PrivacyPolicyDe from "./privacy-policy-de";
import PrivacyPolicyEn from "./privacy-policy-en";

// One text per language instead of single messages: a legal text is read and
// checked as a whole
const TEXTS = { de: PrivacyPolicyDe, en: PrivacyPolicyEn };

export default async function PrivacyPage() {
  const locale = await getLocale();
  const chapter = await getPageSettings();
  const Text = TEXTS[locale];
  return <Text chapter={chapter} platform={{ ...platformConfig(), ...emailProviderOf(chapter) }} date={formatDate(locale, chapter.privacyPolicyDate, "month")} />;
}
