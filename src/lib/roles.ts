import type { Role } from "@prisma/client";

/**
 * What a role may do, in one place. Every check names who is allowed, never
 * who is restricted (`if (role === "EXPERT") restrict`): a role nobody thought
 * of then gets nothing instead of everything.
 *
 * Shared by the APIs, the proxy and pages, so this module imports nothing from
 * the server.
 */

interface RoleRules {
  /** Manages actions and sees signups */
  staff: boolean;
  /** Can be a member of teams. Admins have access to all teams through their role */
  teams: boolean;
  /** What a login needs: the email link and the password, or the link alone */
  login: "password" | "link";
}

// A new role in schema.prisma is a compile error here until it is decided
const ROLES: Record<Role, RoleRules> = {
  ADMIN: { staff: true, teams: false, login: "password" },
  EXPERT: { staff: true, teams: true, login: "password" },
  VOLUNTEER: { staff: false, teams: false, login: "link" },
};

// A role from a token or the database may be one this version doesn't know
export const isKnownRole = (role: Role): boolean => Object.hasOwn(ROLES, role);
const rulesOf = (role: Role): RoleRules | undefined => (isKnownRole(role) ? ROLES[role] : undefined);

/** For database queries that must only find experts and admins */
export const STAFF_ROLES = (Object.keys(ROLES) as Role[]).filter((role) => ROLES[role].staff);

interface WithRole {
  role: Role;
}

const ACCOUNT_PAGE = "/manage/account";
const MY_SIGNUPS_PAGE = "/manage/my-signups";
const MY_CHAPTERS_PAGE = "/manage/my-chapters";

export function isAdmin(user: WithRole): boolean {
  return user.role === "ADMIN";
}

/**
 * Manages all chapters and their settings. Not a role in a chapter but above them: it makes someone
 * an admin of every chapter (asMember() in src/lib/members.ts), so their role is always ADMIN.
 */
export function isPlatformAdmin(user: WithRole & { platformAdmin?: boolean }): boolean {
  return isAdmin(user) && user.platformAdmin === true;
}

/** Experts and admins: the people who manage actions and see signups */
export function isStaff(user: WithRole): boolean {
  return rulesOf(user.role)?.staff === true;
}

export function canHaveTeams(user: WithRole): boolean {
  return rulesOf(user.role)?.teams === true;
}

/** What a login needs besides consent; null for a role that can't log in */
export function loginMethod(user: WithRole): "password" | "link" | null {
  return rulesOf(user.role)?.login ?? null;
}

// Pages of the internal area that only admins may open. All others (actions,
// statistics, user list, account) are open to experts too; the data there is
// limited to their own teams, the APIs check that themselves.
const ADMIN_ONLY_SECTIONS = ["/manage/teams"];

// Only for platform admins, not even for other admins: all chapters and their settings
const PLATFORM_SECTIONS = ["/manage/platform"];

// The only pages of the internal area for logged-in people who are not staff.
// A new page is closed to them until it is added here.
const PAGES_FOR_EVERYONE = [MY_SIGNUPS_PAGE, MY_CHAPTERS_PAGE, ACCOUNT_PAGE];

const isIn = (sections: string[], pathname: string) => sections.some((s) => pathname === s || pathname.startsWith(`${s}/`));

function isAdminOnlyPage(pathname: string): boolean {
  return (
    isIn(ADMIN_ONLY_SECTIONS, pathname) ||
    // Create and edit users (/manage/users/new, /manage/users/[id])
    pathname.startsWith("/manage/users/")
  );
}

/**
 * Where to send a logged-in person who may not open this page of the internal
 * area; null if they may. Only for navigation: the APIs protect the data.
 */
export function pageRedirect(
  user: WithRole & { mustChangePassword?: boolean; platformAdmin?: boolean },
  pathname: string
): string | null {
  // The emergency script set the password: first the person chooses their own
  if (user.mustChangePassword && pathname !== ACCOUNT_PAGE) return ACCOUNT_PAGE;
  if (isStaff(user) && !isPlatformAdmin(user) && isIn(PLATFORM_SECTIONS, pathname)) {
    return "/manage/actions";
  }
  if (isAdmin(user)) return null;
  if (isStaff(user)) return isAdminOnlyPage(pathname) ? "/manage/actions" : null;
  return PAGES_FOR_EVERYONE.includes(pathname) ? null : MY_SIGNUPS_PAGE;
}
