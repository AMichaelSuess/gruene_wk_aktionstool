import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import ChapterProvider from "@/components/ChapterProvider";
import EnvironmentBar from "@/components/EnvironmentBar";
import { publicSettings } from "@/lib/chapter-settings";
import { labelled } from "@/lib/environment";
import { getPageSettings } from "@/lib/page-settings";
import { platformConfig } from "@/lib/platform-config";
import Providers from "./providers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const chapter = await getPageSettings();
  return {
    title: labelled(`Wahlkampfaktionen – ${chapter.shortName}`, platformConfig().environment),
    description: `Koordination von Wahlkampfaktionen für ${chapter.fullName}`,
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
}: Readonly<{
  children: React.ReactNode;
}>) {
  const chapter = publicSettings(await getPageSettings());
  const { environment } = platformConfig();
  return (
    <html
      lang="de"
      data-theme={chapter.theme}
      style={environment ? ({ "--env-bar": "1.75rem" } as CSSProperties) : undefined}
    >
      <head />
      <body className="font-sans antialiased bg-canvas text-ink">
        {environment && <EnvironmentBar environment={environment} />}
        <ChapterProvider chapter={chapter}>
          <Providers>{children}</Providers>
        </ChapterProvider>
      </body>
    </html>
  );
}
