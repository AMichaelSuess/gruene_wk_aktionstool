import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import ChapterProvider from "@/components/ChapterProvider";
import EnvironmentBar from "@/components/EnvironmentBar";
import { publicSettings } from "@/lib/chapter-settings";
import { labelled } from "@/lib/environment";
import { getPageSettings } from "@/lib/page-settings";
import { testEnvironment } from "@/lib/platform-config";
import { isLocale } from "@/i18n/locales";

import Providers from "../providers";
import "../globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const chapter = await getPageSettings();
  const t = await getTranslations("common");
  return {
    title: labelled(t("pageTitle", { chapter: chapter.shortName }), testEnvironment(chapter)),
    description: t("pageDescription", { chapter: chapter.fullName }),
    icons: {
      icon: "/favicon.ico",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  // Any first part of an address ends up here, e.g. "/unknown.txt"
  if (!isLocale(locale)) notFound();
  const settings = await getPageSettings();
  const chapter = publicSettings(settings, locale);
  const environment = testEnvironment(settings);
  return (
    <html
      lang={locale}
      data-theme={chapter.theme}
      style={environment ? ({ "--env-bar": "1.75rem" } as CSSProperties) : undefined}
    >
      <head />
      <body className="font-sans antialiased bg-canvas text-ink">
        {environment && <EnvironmentBar environment={environment} />}
        {/* The layout of each part of the app hands its own texts to the browser */}
        <NextIntlClientProvider messages={null}>
          <ChapterProvider chapter={chapter}>
            <Providers>{children}</Providers>
          </ChapterProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
