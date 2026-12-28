import { Link } from "@/i18n/navigation";
import type { ReactNode } from "react";
import { auth } from "@/lib/auth";
import { getPageSettings } from "@/lib/page-settings";
import PublicHeader from "./PublicHeader";
import LogoutLink from "./LogoutLink";
import Toaster from "@/components/ui/Toaster";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  const chapter = await getPageSettings();

  return (
    <div className="min-h-[calc(100vh_-_var(--env-bar))] flex flex-col">
      <PublicHeader session={session} />

      <main className="flex-1">{children}</main>

      <Toaster />

      <footer className="bg-chrome text-white/70 focus-chrome text-sm border-t-ui-thick border-line">
        <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
            <p className="font-bold case-ui tracking-ui">{chapter.fullName}</p>
            <div className="flex gap-4">
              {session ? (
                <LogoutLink />
              ) : (
                <Link href="/login" className="hover:text-white transition-colors case-ui tracking-ui font-bold">
                  Login
                </Link>
              )}
              <Link href="/privacy" className="hover:text-white transition-colors case-ui tracking-ui font-bold">
                Datenschutz
              </Link>
              <Link href={chapter.imprintUrl} className="hover:text-white transition-colors case-ui tracking-ui font-bold">
                Impressum
              </Link>
            </div>
          </div>
          <p className="text-xs text-white/50 text-center">
            Weiterentwickelt von Michael Süß für {chapter.fullName} (
            <a
              href="https://github.com/AMichaelSuess/gruene_wk_aktionstool"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-white transition-colors"
            >
              GitHub
            </a>
            ) auf Basis des Aktionstools von BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte (
            <a
              href="https://github.com/maassfm/gruene_wk_aktionstool"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-white transition-colors"
            >
              GitHub
            </a>
            )
          </p>
        </div>
      </footer>
    </div>
  );
}
