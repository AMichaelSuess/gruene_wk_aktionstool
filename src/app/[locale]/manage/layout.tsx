import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";
import DashboardShell from "@/components/DashboardShell";
import { pageMessages } from "@/i18n/messages";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider messages={pageMessages(await getLocale(), "manage")}>
      <DashboardShell>{children}</DashboardShell>
    </NextIntlClientProvider>
  );
}
