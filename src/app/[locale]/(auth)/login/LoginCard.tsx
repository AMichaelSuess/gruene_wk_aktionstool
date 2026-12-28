"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import BrandLogo from "@/components/BrandLogo";
import { useChapter } from "@/components/ChapterProvider";
import Button from "@/components/ui/Button";

interface LoginCardProps {
  title: string;
  children: ReactNode;
  /** For a form with several fields: on a large screen, it should need no scrolling */
  wide?: boolean;
}

/** Frame of the login pages: logo, chapter, a card with `title`, link back */
export default function LoginCard({ title, children, wide = false }: LoginCardProps) {
  const t = useTranslations("login");
  const { shortName } = useChapter();
  return (
    <div className="min-h-[calc(100vh_-_var(--env-bar))] bg-canvas flex items-center justify-center px-4 py-8">
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className={`text-center ${wide ? "mb-6" : "mb-8"}`}>
          <div className="mb-4 flex justify-center"><BrandLogo variant="onLight" size={64} /></div>
          <h1 className="font-headline text-3xl font-bold text-primary case-ui tracking-ui">
            {shortName}
          </h1>
          <p className="text-gray-600 mt-2">{t("portal")}</p>
        </div>

        <div className="bg-white rounded-card border-ui border-line p-6 sm:p-8 shadow-ui-lg">
          <h2 className={`font-headline text-xl font-bold text-primary case-ui ${wide ? "mb-4" : "mb-6"}`}>{title}</h2>
          {children}
        </div>

        <p className="text-center text-sm text-gray-500 mt-6">
          {t("noAccountNeeded")}
        </p>
        <div className="text-center mt-3">
          <Link href="/" className="text-sm text-gray-500 hover:text-primary transition-colors">
            {t("back")}
          </Link>
        </div>
      </div>
    </div>
  );
}

/** While a page behind an email link asks the server about its token */
export function LinkLoading({ title, wide }: { title?: string; wide?: boolean }) {
  const t = useTranslations();
  return (
    <LoginCard title={title ?? t("login.title")} wide={wide}>
      <p className="text-ink">{t("common.loading")}</p>
    </LoginCard>
  );
}

/** The server could not be asked, which says nothing about the link */
export function LinkError({ onRetry }: { onRetry: () => Promise<unknown> }) {
  const t = useTranslations("login");
  return (
    <LoginCard title={t("didNotWork")}>
      <p className="text-ink">{t("waitAndRetry")}</p>
      <Button className="mt-6 w-full" onClick={onRetry}>
        {t("tryAgain")}
      </Button>
    </LoginCard>
  );
}
