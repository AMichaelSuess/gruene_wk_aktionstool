/**
 * Security tests: what a role may do (src/lib/roles.ts, src/lib/action-teams.ts)
 *
 * A role the app doesn't know gets nothing: no actions, not even ones it
 * created or of teams it still has, and no page but the own signups and account.
 */
import { readdirSync } from "fs";
import path from "path";
import { Role } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { hasActionAccess, keepsOwnTeam, manageableActionWhere, removesForeignTeam } from "@/lib/action-teams";
import { STAFF_ROLES, canHaveTeams, isAdmin, isStaff, loginMethod, pageRedirect } from "@/lib/roles";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { ADMIN_SESSION, EXPERT_TEAM_A, EXPERT_TEAM_B, UNKNOWN_ROLE, VOLUNTEER_SESSION } from "./helpers";

vi.mock("@/lib/db", () => ({ prisma: {} }));

const admin = ADMIN_SESSION.user;
const expert = EXPERT_TEAM_A.user;
const unknown = UNKNOWN_ROLE.user;
const volunteer = VOLUNTEER_SESSION.user;

describe("what a role may do", () => {
  it("is decided for every role; only experts and admins are staff and need a password", () => {
    const table = Object.values(Role).map((role) => [role, isStaff({ role }), isAdmin({ role }), canHaveTeams({ role }), loginMethod({ role })]);
    expect(table).toEqual([
      ["ADMIN", true, true, false, "password"],
      ["EXPERT", true, false, true, "password"],
      ["VOLUNTEER", false, false, false, "link"],
    ]);
    expect(STAFF_ROLES).toEqual(["ADMIN", "EXPERT"]);
  });

  it("an unknown role gets nothing and can't log in", () => {
    for (const role of [unknown.role, "constructor" as string as Role]) {
      expect([isStaff({ role }), isAdmin({ role }), canHaveTeams({ role }), loginMethod({ role })]).toEqual([false, false, false, null]);
    }
  });
});

describe("access to actions", () => {
  const teamA = { createdById: "someone", teams: [{ teamId: "team-a" }] };

  it("admins reach all actions, experts those of their teams and their own", () => {
    expect(manageableActionWhere(admin)).toEqual({});
    expect(manageableActionWhere(expert)).toEqual({
      OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }],
    });
    expect(hasActionAccess(admin, teamA)).toBe(true);
    expect(hasActionAccess(expert, teamA)).toBe(true);
    expect(hasActionAccess(EXPERT_TEAM_B.user, teamA)).toBe(false);
    expect(hasActionAccess(EXPERT_TEAM_B.user, { ...teamA, createdById: "expert-b" })).toBe(true);
  });

  it.each([volunteer, unknown])("$role reaches none, not even as creator or team member", (user) => {
    const own = { createdById: user.id, teams: [{ teamId: "team-a" }] };
    // An empty OR matches nothing in Prisma
    expect(manageableActionWhere(user)).toEqual({ OR: [] });
    expect(hasActionAccess(user, own)).toBe(false);
    expect(keepsOwnTeam(user, own, ["team-a"])).toBe(false);
    expect(removesForeignTeam(user, own, ["team-a"])).toBe(true);
  });
});

describe("pages of the internal area", () => {
  // "/manage/actions/[id]" → "/manage/actions/id-1"
  const pages = readdirSync(path.join(process.cwd(), "src/app/[locale]/manage"), { recursive: true, encoding: "utf8" })
    .filter((file) => path.basename(file) === "page.tsx")
    .map((file) => path.posix.join("/manage", path.dirname(file)).replace(/\[\w+\]/g, "id-1"));

  it.each([volunteer, unknown])("$role may open only the own signups, chapters and account", (user) => {
    expect(pages.filter((page) => pageRedirect(user, page) === null).sort()).toEqual(["/manage/account", "/manage/my-chapters", "/manage/my-signups"]);
    expect(pageRedirect(user, "/manage")).toBe("/manage/my-signups");
    // A page that doesn't exist yet is closed too
    expect(pageRedirect(user, "/manage/new-page")).toBe("/manage/my-signups");
    expect(pageRedirect(user, "/manage/account/new-page")).toBe("/manage/my-signups");
  });

  const PLATFORM_PAGES = ["/manage/platform", "/manage/platform/id-1", "/manage/platform/new", "/manage/platform/showcase"];

  it("experts are sent from the admin pages to the actions, admins may open every page but those for platform admins", () => {
    expect(pages.filter((page) => pageRedirect(expert, page) !== null).sort()).toEqual([
      ...PLATFORM_PAGES,
      "/manage/teams",
      "/manage/teams/id-1",
      "/manage/teams/new",
      "/manage/users/id-1",
      "/manage/users/new",
    ]);
    expect(pageRedirect(expert, "/manage/teams")).toBe("/manage/actions");
    expect(pages.filter((page) => pageRedirect(admin, page) !== null).sort()).toEqual(PLATFORM_PAGES);
    expect(pages.filter((page) => pageRedirect({ ...admin, platformAdmin: true }, page) !== null)).toEqual([]);
    expect(pageRedirect({ ...expert, platformAdmin: true }, "/manage/platform")).toBe("/manage/actions");
  });

  it("the proxy redirects by role and sends anonymous visitors to the login", async () => {
    let session: { user: typeof admin } | null = null;
    vi.doMock("@/lib/auth", () => ({ auth: (handler: (req: object) => unknown) => (req: object) => handler(Object.assign(req, { auth: session })) }));
    const { default: proxy } = await import("@/proxy");
    const { NextRequest } = await import("next/server");
    const open = async (page: string, user: typeof admin | null) => {
      session = user && { user };
      const req = new NextRequest(`${BERLIN_MITTE.origin}${page}`, { headers: { host: BERLIN_MITTE.hostname } });
      const res = await proxy(req, {} as never);
      return res?.headers.get("location") ?? null;
    };

    expect(await open("/de/manage/actions", null)).toBe(BERLIN_MITTE.origin + "/de/login");
    expect(await open("/de/manage/actions", unknown)).toBe(BERLIN_MITTE.origin + "/de/manage/my-signups");
    expect(await open("/de/manage/account", unknown)).toBeNull();
    expect(await open("/de/manage", volunteer)).toBe(BERLIN_MITTE.origin + "/de/manage/my-signups");
    expect(await open("/de/manage/users", volunteer)).toBe(BERLIN_MITTE.origin + "/de/manage/my-signups");
    expect(await open("/de/manage/account", volunteer)).toBeNull();
    expect(await open("/de/manage/teams", expert)).toBe(BERLIN_MITTE.origin + "/de/manage/actions");
    expect(await open("/de/manage/actions", expert)).toBeNull();
    expect(await open("/de/manage/teams", admin)).toBeNull();
  });
});
