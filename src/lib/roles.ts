import type { Role } from "@prisma/client";

/**
 * What a role may do, in one place. Every check names who is allowed, never
 * who is restricted (`if (role === "EXPERT") restrict`): a role nobody thought
 * of then gets nothing instead of everything.
 *
 * Shared by the APIs, the proxy and pages, so this module imports nothing from
 * the server.
 */

// A new role in schema.prisma is a compile error here until it is decided
const STAFF: Record<Role, boolean> = { ADMIN: true, EXPERT: true };

interface WithRole {
  role: Role;
}

const ACCOUNT_PAGE = "/manage/account";

export function isAdmin(user: WithRole): boolean {
  return user.role === "ADMIN";
}

/** Experts and admins: the people who manage actions and see signups */
export function isStaff(user: WithRole): boolean {
  // The role comes from a token, so it may be one this version doesn't know
  return STAFF[user.role] === true;
}

// Pages of the internal area that only admins may open. All others (actions,
// statistics, user list, account) are open to experts too; the data there is
// limited to their own teams, the APIs check that themselves.
const ADMIN_ONLY_SECTIONS = ["/manage/teams", "/manage/districts"];

// The only pages of the internal area for logged-in people who are not staff.
// A new page is closed to them until it is added here.
const PAGES_FOR_EVERYONE = [ACCOUNT_PAGE];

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
export function pageRedirect(user: WithRole & { mustChangePassword?: boolean }, pathname: string): string | null {
  // An admin set the password: first the person chooses their own
  if (user.mustChangePassword && pathname !== ACCOUNT_PAGE) return ACCOUNT_PAGE;
  if (isAdmin(user)) return null;
  if (isStaff(user)) return isAdminOnlyPage(pathname) ? "/manage/actions" : null;
  return PAGES_FOR_EVERYONE.includes(pathname) ? null : ACCOUNT_PAGE;
}
