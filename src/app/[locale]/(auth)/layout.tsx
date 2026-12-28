import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { pageMessages } from "@/i18n/messages";

export default async function LoginLayout({ children }: { children: ReactNode }) {
  return <NextIntlClientProvider messages={pageMessages(await getLocale(), "login")}>{children}</NextIntlClientProvider>;
}
