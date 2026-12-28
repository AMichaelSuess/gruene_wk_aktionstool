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
  /** Name of the role in the UI */
  label: string;
  /** Manages actions and sees signups */
  staff: boolean;
  /** Can be a member of teams. Admins have access to all teams through their role */
  teams: boolean;
  /** What a login needs: the email link and the password, or the link alone */
  login: "password" | "link";
}

// A new role in schema.prisma is a compile error here until it is decided
const ROLES: Record<Role, RoleRules> = {
  ADMIN: { label: "Admin", staff: true, teams: false, login: "password" },
  EXPERT: { label: "Expert*in", staff: true, teams: true, login: "password" },
  VOLUNTEER: { label: "Freiwillige*r", staff: false, teams: false, login: "link" },
};

// A role from a token or the database may be one this version doesn't know
const rulesOf = (role: Role): RoleRules | undefined => (Object.hasOwn(ROLES, role) ? ROLES[role] : undefined);

/** For database queries that must only find experts and admins */
export const STAFF_ROLES = (Object.keys(ROLES) as Role[]).filter((role) => ROLES[role].staff);

interface WithRole {
  role: Role;
}

const ACCOUNT_PAGE = "/manage/account";
const MY_SIGNUPS_PAGE = "/manage/my-signups";

export function isAdmin(user: WithRole): boolean {
  return user.role === "ADMIN";
}

/**
 * May change the settings of the chapter. Not a role: an admin with an
 * additional right, which counts for nobody else.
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

/** The role in the UI; names a platform admin as such where `platformAdmin` is known */
export function roleLabel(user: WithRole & { platformAdmin?: boolean }): string {
  if (isPlatformAdmin(user)) return "Plattform-Admin";
  return rulesOf(user.role)?.label ?? "";
}

// Pages of the internal area that only admins may open. All others (actions,
// statistics, user list, account) are open to experts too; the data there is
// limited to their own teams, the APIs check that themselves.
const ADMIN_ONLY_SECTIONS = ["/manage/teams", "/manage/districts"];

// Only for platform admins, not even for other admins
const CHAPTER_PAGE = "/manage/chapter";

// The only pages of the internal area for logged-in people who are not staff.
// A new page is closed to them until it is added here.
const PAGES_FOR_EVERYONE = [MY_SIGNUPS_PAGE, ACCOUNT_PAGE];

function isAdminOnlyPage(pathname: string): boolean {
  return (
    ADMIN_ONLY_SECTIONS.some((s) => pathname === s || pathname.startsWith(`${s}/`)) ||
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
  if (isStaff(user) && !isPlatformAdmin(user) && (pathname === CHAPTER_PAGE || pathname.startsWith(`${CHAPTER_PAGE}/`))) {
    return "/manage/actions";
  }
  if (isAdmin(user)) return null;
  if (isStaff(user)) return isAdminOnlyPage(pathname) ? "/manage/actions" : null;
  return PAGES_FOR_EVERYONE.includes(pathname) ? null : MY_SIGNUPS_PAGE;
}
