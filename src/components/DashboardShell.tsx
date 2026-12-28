"use client";

import { Link, usePathname } from "@/i18n/navigation";
import BrandLogo from "@/components/BrandLogo";
import { useChapter } from "@/components/ChapterProvider";
import HeaderRow from "@/components/HeaderRow";
import { useSession } from "next-auth/react";
import { useState, type ReactNode } from "react";
import type { Role } from "@prisma/client";
import { districtWords, type DistrictLabels } from "@/lib/district-label";
import { useLogOut } from "@/components/useLogOut";
import NavIcon, { type NavIconName } from "@/components/NavIcon";
import { isPlatformAdmin, isStaff, roleLabel } from "@/lib/roles";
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

const actions: NavItem = { href: "/manage/actions", label: "Aktionen", icon: "actions", activePrefix: "/manage/actions/" };
const statistics: NavItem = { href: "/manage/statistics", label: "Statistik", icon: "statistics" };
const user: NavItem = { href: "/manage/users", label: "Benutzer*innen", icon: "users", activePrefix: "/manage/users/" };

const mySignups: NavItem = { href: "/manage/my-signups", label: "Meine Anmeldungen", icon: "signups" };
const account: NavItem = { href: "/manage/account", label: "Mein Konto", icon: "account" };

// Experts: statistics and users show only their own teams
const expertSections: NavSection[] = [{ items: [actions, statistics, user] }];

const settings: NavItem = { href: "/manage/chapter", label: "Kreisverband", icon: "settings" };

const adminSections = (words: DistrictLabels, platformAdmin: boolean): NavSection[] => [
  { items: [actions, statistics] },
  {
    title: "Verwaltung",
    items: [
      { href: "/manage/teams", label: "Teams", icon: "teams", activePrefix: "/manage/teams/" },
      { href: "/manage/districts", label: words.plural, icon: "districts", activePrefix: "/manage/districts/" },
      user,
      ...(platformAdmin ? [settings] : []),
    ],
  },
];

const SECTIONS: Record<Role, (words: DistrictLabels, platformAdmin: boolean) => NavSection[]> = {
  ADMIN: adminSections,
  EXPERT: () => expertSections,
  VOLUNTEER: () => [{ items: [mySignups] }],
};

function isActive(item: NavItem, pathname: string) {
  return pathname === item.href || (!!item.activePrefix && pathname.startsWith(item.activePrefix));
}

const itemClass =
  "flex items-center gap-3 rounded-button px-3 py-2 text-sm font-bold case-ui tracking-ui transition-colors border-ui mb-1";
const idleItemClass = "text-ink border-transparent hover:border-line hover:shadow-ui-sm hover:bg-hover";

/**
 * Shared layout of the internal area (dashboard and administration).
 * One sidebar for all roles; the section "Verwaltung" appears only for
 * admins, and volunteers see only their own signups. Name, role, "Mein Konto" and "Abmelden" are at
 * the bottom, for experts and admins also their own signups.
 */
export default function DashboardShell({ children }: { children: ReactNode }) {
  const words = districtWords(useChapter());
  const pathname = usePathname();
  const logOut = useLogOut();
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: session } = useSession();
  // Nothing until the role is known, so nobody sees entries that aren't theirs
  const sections = (session && SECTIONS[session.user.role]?.(words, isPlatformAdmin(session.user))) ?? [];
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
              aria-label="Menü"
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
              Wahlkampfaktionen
              {staff && <span className="text-accent font-bold"> · Interner Bereich</span>}
            </span>
          }
          link={
            staff
              ? {
                  href: "/",
                  label: "Öffentliche Seite ansehen →",
                  mobileLabel: "Öffentliche Seite →",
                  icon: "public",
                }
              : { href: "/", label: "Zu den Aktionen →", icon: "public" }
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
                {section.title && (
                  <p className="px-3 mb-2 text-xs font-bold case-ui tracking-ui text-ink/60">
                    {section.title}
                  </p>
                )}
                {section.items.map(renderItem)}
              </div>
            ))}
          </nav>

          <div className="mt-auto pt-4 border-t-ui border-line">
            {session && (
              <div className="px-3 my-3">
                <p className="text-sm font-bold text-ink break-words">{session.user.name}</p>
                <p className="text-xs text-ink/60">
                  Angemeldet als {roleLabel(session.user)}
                </p>
              </div>
            )}
            {(staff ? [mySignups, account] : [account]).map(renderItem)}
            <button
              onClick={() => { setMenuOpen(false); void logOut("/"); }}
              className={`${itemClass} ${idleItemClass} w-full text-left`}
            >
              <NavIcon name="logout" /> Abmelden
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
