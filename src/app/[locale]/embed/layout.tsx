import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { pageMessages } from "@/i18n/messages";

export default async function EmbedLayout({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider messages={pageMessages(await getLocale(), "embed", "signupForm")}>
      <div className="bg-white">{children}</div>
    </NextIntlClientProvider>
  );
}
