import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";

// The internal area starts with the action list. Other roles never get here: the
// proxy sends them to their first page (pageRedirect() in src/lib/roles.ts)
export default async function ManagePage() {
  redirect({ href: "/manage/actions", locale: await getLocale() });
}
