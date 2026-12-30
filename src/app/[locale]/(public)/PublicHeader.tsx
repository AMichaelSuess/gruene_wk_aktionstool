"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import type { Session } from "next-auth";
import BrandLogo from "@/components/BrandLogo";
import { useChapter } from "@/components/ChapterProvider";
import CampaignHero from "@/components/CampaignHero";
import HeaderRow, { type HeaderLink } from "@/components/HeaderRow";
import { isStaff } from "@/lib/roles";
import { themeConfig } from "@/lib/theme";

/**
 * Header of the public pages. In themes with a campaign hero, the hero
 * replaces the header on the home page.
 */
export default function PublicHeader({ session, closed }: { session: Session | null; closed?: boolean }) {
  const t = useTranslations();
  const { hero } = themeConfig(useChapter().theme);
  const pathname = usePathname();
  // Visitors get the login, except in a closed chapter, which has none.
  // Logged-in users only see the switch to the internal area, as the counterpart
  // to "Oeffentliche Seite ansehen" in the internal area. Volunteers have none, only their own signups
  const link: HeaderLink | undefined = !session
    ? closed
      ? undefined
      : { href: "/login", label: t("public.header.login"), icon: "internal" }
    : isStaff(session.user)
      ? { href: "/manage/actions", label: t("public.header.internalArea"), icon: "internal" }
      : { href: "/manage/my-signups", label: t("public.header.mySignups"), icon: "signups" };

  if (hero && pathname === "/") {
    return <CampaignHero hero={hero} link={link} />;
  }

  return (
    // Same fixed height as the header in the internal area, so nothing jumps when switching
    <header className="bg-chrome text-white focus-chrome sticky top-(--env-bar) z-50 h-16 border-b-ui-thick border-line">
      <HeaderRow
        className="max-w-7xl mx-auto px-4 h-full flex items-center justify-between gap-4"
        brandHref="/"
        logo={<BrandLogo variant="onDark" size={36} />}
        nameClass="font-headline font-bold text-lg case-ui tracking-ui"
        subtitle={<span className="hidden sm:inline text-sm text-white/70 ml-2">{t("common.campaignActions")}</span>}
        link={link}
      />
    </header>
  );
}
