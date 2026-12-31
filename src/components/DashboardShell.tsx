"use client";

import type { Translate } from "@/i18n/messages";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import BrandLogo from "@/components/BrandLogo";
import HeaderRow from "@/components/HeaderRow";
import { useSession } from "next-auth/react";
import { useState, type ReactNode } from "react";
import type { Role } from "@prisma/client";
import { useLabels } from "@/components/useLabels";
import { useLogOut } from "@/components/useLogOut";
import { useMyChapters } from "@/components/useMyChapters";
import NavIcon, { type NavIconName } from "@/components/NavIcon";
import { isPlatformAdmin, isStaff } from "@/lib/roles";
import Toaster from "@/components/ui/Toaster";

interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
  // Further paths for which the entry counts as active (subpages)
  activePrefix?: string;
}

interface NavSection {
  // Without a title when the only entry already says what it is about
  title?: string;
  items: NavItem[];
}

function navItems(t: Translate) {
  return {
    actions: { href: "/manage/actions", label: t("fields.actions"), icon: "actions", activePrefix: "/manage/actions/" },
    statistics: { href: "/manage/statistics", label: t("manage.nav.statistics"), icon: "statistics" },
    users: { href: "/manage/users", label: t("manage.nav.users"), icon: "users", activePrefix: "/manage/users/" },
    mySignups: { href: "/manage/my-signups", label: t("manage.mySignups.title"), icon: "signups" },
    myChapters: { href: "/manage/my-chapters", label: t("manage.myChapters.title"), icon: "switch" },
    account: { href: "/manage/account", label: t("manage.myAccount"), icon: "account" },
    chapters: { href: "/manage/platform", label: t("manage.nav.platform"), icon: "chapters", activePrefix: "/manage/platform/" },
    showcase: { href: "/manage/platform/showcase", label: t("manage.nav.showcase"), icon: "showcase" },
    teams: { href: "/manage/teams", label: t("fields.teams"), icon: "teams", activePrefix: "/manage/teams/" },
  } satisfies Record<string, NavItem>;
}

type NavItems = ReturnType<typeof navItems>;

type Sections = (t: Translate, items: NavItems, platformAdmin: boolean) => NavSection[];

const campaign = (t: Translate, items: NavItems) => ({ title: t("manage.nav.campaign"), items: [items.actions, items.statistics] });

const SECTIONS: Record<Role, Sections> = {
  ADMIN: (t, items, platformAdmin) => [
    campaign(t, items),
    { title: t("manage.nav.chapter"), items: [items.teams, items.users] },
    ...(platformAdmin ? [{ title: t("manage.nav.platformArea"), items: [items.chapters, items.showcase] }] : []),
  ],
  // Experts: statistics and users show only their own teams
  EXPERT: (t, items) => [campaign(t, items), { title: t("manage.nav.chapter"), items: [items.users] }],
  VOLUNTEER: (_t, items) => [{ items: [items.mySignups] }],
};

function isActive(item: NavItem, pathname: string) {
  if (pathname === item.href) return true;
  // The showcase has its own entry
  return !!item.activePrefix && pathname.startsWith(item.activePrefix) && pathname !== "/manage/platform/showcase";
}

const titleClass = "px-3 mb-2 text-xs font-bold case-ui tracking-ui text-ink/60";
const itemClass =
  "flex items-center gap-3 rounded-button px-3 py-2 text-sm font-bold case-ui tracking-ui transition-colors border-ui mb-1";
const idleItemClass = "text-ink border-transparent hover:border-line hover:shadow-ui-sm hover:bg-hover";

/**
 * Shared layout of the internal area (dashboard and administration).
 * One sidebar for all roles, with a section each for the campaign, the chapter and, for platform
 * admins, the platform; volunteers see only their own signups. What belongs to the person is at
 * the bottom: name, role, "Mein Konto" and "Abmelden", for experts and admins also their own signups,
 * and the way to their other chapters for people who have any.
 */
export default function DashboardShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const items = navItems(t);
  const { roleLabel } = useLabels();
  const pathname = usePathname();
  const logOut = useLogOut();
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: session } = useSession();
  const severalChapters = useMyChapters().length > 1;
  // Nothing until the role is known, so nobody sees entries that aren't theirs
  const sections = (session && SECTIONS[session.user.role]?.(t, items, isPlatformAdmin(session.user))) ?? [];
  const staff = !!session && isStaff(session.user);

  const renderItem = (item: NavItem) => (
    <Link
      key={item.href}
      href={item.href}
      onClick={() => setMenuOpen(false)}
      className={`${itemClass} ${
        isActive(item, pathname) ? "bg-primary text-white border-line shadow-ui-sm" : idleItemClass
      }`}
    >
      <NavIcon name={item.icon} />
      {item.label}
    </Link>
  );

  return (
    <div className="min-h-[calc(100vh_-_var(--env-bar))] bg-canvas">
      {/* Fixed height h-16 so the sidebar below can dock exactly */}
      <header className="bg-chrome text-white focus-chrome sticky top-(--env-bar) z-50 h-16 border-b-ui-thick border-line">
        <HeaderRow
          className="max-w-7xl mx-auto px-4 h-full flex items-center justify-between gap-4"
          start={
            <button
              className="md:hidden text-xl"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={t("manage.nav.menu")}
            >
              ☰
            </button>
          }
          // The first page of each role, see pageRedirect() in src/lib/roles.ts
          brandHref={staff ? "/manage/actions" : "/manage"}
          logo={<BrandLogo variant="onDark" size={36} />}
          nameClass="font-headline font-bold text-lg case-ui tracking-ui"
          subtitle={
            <span className="hidden sm:inline text-sm text-white/70 ml-2">
              {t("common.campaignActions")}
              {staff && <span className="text-accent font-bold"> · {t("manage.nav.internalArea")}</span>}
            </span>
          }
          link={
            staff
              ? {
                  href: "/",
                  label: t("manage.nav.publicPage"),
                  mobileLabel: t("manage.nav.publicPageShort"),
                  icon: "public",
                }
              : { href: "/", label: t("manage.nav.toActions"), icon: "public" }
          }
        />
      </header>

      <div className="max-w-7xl mx-auto flex">
        {/* Mobile: the sidebar lies over the content, a click beside it closes it */}
        {menuOpen && (
          <div
            className="md:hidden fixed inset-0 top-[calc(4rem_+_var(--env-bar))] z-30 bg-ink/40"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <aside
          className={`${
            menuOpen ? "flex" : "hidden"
          } md:flex flex-col w-64 shrink-0 bg-white border-r-ui border-line p-4 fixed top-[calc(4rem_+_var(--env-bar))] bottom-0 left-0 z-40 overflow-y-auto md:sticky md:z-auto md:h-[calc(100vh_-_4rem_-_var(--env-bar))]`}
        >
          <nav className="space-y-4">
            {sections.map((section, i) => (
              <div key={section.title ?? i}>
                {section.title && <p className={titleClass}>{section.title}</p>}
                {section.items.map(renderItem)}
              </div>
            ))}
          </nav>

          <div className="mt-auto pt-4 border-t-ui border-line">
            {session && (
              <div className="px-3 my-3">
                <p className="text-sm font-bold text-ink break-words">{session.user.name}</p>
                <p className="text-xs text-ink/60">
                  {t("manage.nav.loggedInAs", { role: roleLabel(session.user) })}
                </p>
              </div>
            )}
            {staff && <p className={titleClass}>{t("manage.nav.personal")}</p>}
            {[...(staff ? [items.mySignups] : []), items.account, ...(severalChapters ? [items.myChapters] : [])].map(renderItem)}
            <button
              onClick={() => { setMenuOpen(false); void logOut("/"); }}
              className={`${itemClass} ${idleItemClass} w-full text-left`}
            >
              <NavIcon name="logout" /> {t("manage.nav.logOut")}
            </button>
          </div>
        </aside>

        {/* Content that is too wide scrolls in here instead of shifting the whole page
            including the header sideways. Note: sticky inside is relative to main. */}
        <main className="flex-1 min-w-0 overflow-x-auto p-4 md:p-8">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}
