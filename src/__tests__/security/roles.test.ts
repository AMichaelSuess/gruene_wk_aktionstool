/**
 * Security tests: what a role may do (src/lib/roles.ts, src/lib/action-teams.ts)
 *
 * A role the app doesn't know gets nothing: no actions, not even ones it
 * created or of teams it still has, and no page but the own account.
 */
import { readdirSync } from "fs";
import path from "path";
import { describe, expect, it, vi } from "vitest";
import { hasActionAccess, keepsOwnTeam, manageableActionWhere, removesForeignTeam } from "@/lib/action-teams";
import { pageRedirect } from "@/lib/roles";
import { ADMIN_SESSION, EXPERT_TEAM_A, EXPERT_TEAM_B, UNKNOWN_ROLE } from "./helpers";

vi.mock("@/lib/db", () => ({ prisma: {} }));

const admin = ADMIN_SESSION.user;
const expert = EXPERT_TEAM_A.user;
const unknown = UNKNOWN_ROLE.user;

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

  it("an unknown role reaches none, not even as creator or team member", () => {
    const own = { createdById: unknown.id, teams: [{ teamId: "team-a" }] };
    // An empty OR matches nothing in Prisma
    expect(manageableActionWhere(unknown)).toEqual({ OR: [] });
    expect(hasActionAccess(unknown, own)).toBe(false);
    expect(keepsOwnTeam(unknown, own, ["team-a"])).toBe(false);
    expect(removesForeignTeam(unknown, own, ["team-a"])).toBe(true);
  });
});

describe("pages of the internal area", () => {
  // "/manage/actions/[id]" → "/manage/actions/id-1"
  const pages = readdirSync(path.join(process.cwd(), "src/app/manage"), { recursive: true, encoding: "utf8" })
    .filter((file) => path.basename(file) === "page.tsx")
    .map((file) => path.posix.join("/manage", path.dirname(file)).replace(/\[\w+\]/g, "id-1"));

  it("an unknown role may open only the account page", () => {
    expect(pages.filter((page) => pageRedirect(unknown, page) === null)).toEqual(["/manage/account"]);
    expect(pageRedirect(unknown, "/manage/actions")).toBe("/manage/account");
    // A page that doesn't exist yet is closed too
    expect(pageRedirect(unknown, "/manage/new-page")).toBe("/manage/account");
    expect(pageRedirect(unknown, "/manage/account/new-page")).toBe("/manage/account");
  });

  it("experts are sent from the admin pages to the actions, admins may open every page", () => {
    expect(pages.filter((page) => pageRedirect(expert, page) !== null).sort()).toEqual([
      "/manage/districts",
      "/manage/districts/id-1",
      "/manage/teams",
      "/manage/teams/id-1",
      "/manage/teams/new",
      "/manage/users/id-1",
      "/manage/users/new",
    ]);
    expect(pageRedirect(expert, "/manage/teams")).toBe("/manage/actions");
    expect(pages.filter((page) => pageRedirect(admin, page) !== null)).toEqual([]);
  });

  it("the proxy redirects by role and sends anonymous visitors to the login", async () => {
    vi.doMock("@/lib/auth", () => ({ auth: (handler: unknown) => handler }));
    const { default: proxy } = await import("@/proxy");
    const { NextRequest } = await import("next/server");
    const open = async (page: string, user: typeof admin | null) => {
      const req = Object.assign(new NextRequest(`http://localhost:3000${page}`), { auth: user && { user } });
      const res = await proxy(req, {} as never);
      return res?.headers.get("location") ?? null;
    };

    expect(await open("/manage/actions", null)).toBe("http://localhost:3000/login");
    expect(await open("/manage/actions", unknown)).toBe("http://localhost:3000/manage/account");
    expect(await open("/manage/account", unknown)).toBeNull();
    expect(await open("/manage/teams", expert)).toBe("http://localhost:3000/manage/actions");
    expect(await open("/manage/actions", expert)).toBeNull();
    expect(await open("/manage/teams", admin)).toBeNull();
  });
});
