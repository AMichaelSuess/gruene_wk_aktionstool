import type { Metadata, Viewport } from "next";
import ChapterProvider from "@/components/ChapterProvider";
import { publicSettings } from "@/lib/chapter-settings";
import { getPageSettings } from "@/lib/page-settings";
import Providers from "./providers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const chapter = await getPageSettings();
  return {
    title: `Wahlkampfaktionen – ${chapter.shortName}`,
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
  return (
    <html lang="de" data-theme={chapter.theme}>
      <head />
      <body className="font-sans antialiased bg-canvas text-ink">
        <ChapterProvider chapter={chapter}>
          <Providers>{children}</Providers>
        </ChapterProvider>
      </body>
    </html>
  );
}
