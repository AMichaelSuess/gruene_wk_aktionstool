/**
 * Security tests: platform admins
 *
 * Only they may change the settings of the chapter, and only they may touch
 * the account of a platform admin: any other admin could otherwise take it
 * over by changing its email address.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { translator } from "@/i18n/messages";
import { labels } from "@/lib/labels";
import { isPlatformAdmin, pageRedirect } from "@/lib/roles";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { ADMIN_SESSION, EXPERT_TEAM_A, UNKNOWN_ROLE, VOLUNTEER_SESSION, createJsonRequest, createRequest, mockAuth } from "./helpers";
import { fakePeople, type Person } from "../people";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => true) }));
const people = fakePeople();
const mockPrisma = people.withModels({
  loginToken: mockModel("loginToken", "deleteMany"),
  passwordToken: mockModel("passwordToken", "deleteMany", "create"),
}) satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
// After the mocks it uses
const { mayManageAccount, requirePlatformAdmin } = await import("@/lib/require-role");

const ME = ADMIN_SESSION.user.id;
const TARGET = {
  id: "user-1", firstName: "Paula", email: "paula@example.org", role: "ADMIN", active: true, platformAdmin: true, _count: { actions: 0 },
} satisfies Person;

/** The acting admin and the account they want to change, as the database has them */
function database(me: Partial<Person>, target: Person = TARGET) {
  people.set([{ id: ME, email: "me@example.org", role: "ADMIN", active: true, platformAdmin: false, ...me }, target]);
}

beforeEach(async () => {
  vi.clearAllMocks();
  people.reset([]);
  await mockAuth(ADMIN_SESSION);
});

describe("requirePlatformAdmin", () => {
  it("asks the database, whatever the session says", async () => {
    await mockAuth({ user: { ...ADMIN_SESSION.user, platformAdmin: true } });
    database({ platformAdmin: false });
    const refused = await requirePlatformAdmin();
    expect(refused instanceof NextResponse && refused.status).toBe(403);
    database({ platformAdmin: true });
    expect(await requirePlatformAdmin()).not.toBeInstanceOf(NextResponse);
  });

  it.each([{ role: "EXPERT" as const }, { role: "VOLUNTEER" as const }, { active: false }])("the flag alone is not enough: %o", async (me) => {
    database({ platformAdmin: true, ...me });
    const refused = await requirePlatformAdmin();
    expect(refused instanceof NextResponse && refused.status).toBe(403);
  });

  it("everyone else is refused without asking the database", async () => {
    for (const [session, status] of [[null, 401], [EXPERT_TEAM_A, 403], [VOLUNTEER_SESSION, 403], [UNKNOWN_ROLE, 403]] as const) {
      await mockAuth(session);
      const refused = await requirePlatformAdmin();
      expect(refused instanceof NextResponse && refused.status).toBe(status);
    }
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("account of a platform admin", () => {
  const params = { params: Promise.resolve({ id: TARGET.id }) };
  async function calls() {
    const { PUT, DELETE } = await import("@/app/api/users/[id]/route");
    const { POST } = await import("@/app/api/users/[id]/password-link/route");
    return {
      change: () => PUT(createJsonRequest("/api/users/x", { email: "mine@example.org" }, "PUT"), params),
      remove: () => DELETE(createRequest("/api/users/x", { method: "DELETE" }), params),
      sendLink: () => POST(createRequest("/api/users/x", { method: "POST" }), params),
    };
  }

  it("another admin can't change or delete it, or send a password link", async () => {
    database({ platformAdmin: false });
    for (const call of Object.values(await calls())) {
      const res = await call();
      expect(res.status).toBe(403);
      expect(await jsonOf(res)).toMatchObject({ code: "platformAdminProtected" });
    }
    expect(people.get(TARGET.id)).toMatchObject(TARGET);
    expect(mockPrisma.passwordToken.create).not.toHaveBeenCalled();
  });

  it("another platform admin can", async () => {
    database({ platformAdmin: true });
    const { sendLink, change, remove } = await calls();
    for (const call of [sendLink, change, remove]) expect((await call()).status).toBe(200);
    expect(people.get(TARGET.id)).toBeNull();
  });

  it("deleting fails if the person became a platform admin in the meantime", async () => {
    database({ platformAdmin: false }, { ...TARGET, platformAdmin: false });
    // Between reading the account and removing it
    mockPrisma.user.updateMany.mockImplementationOnce(async () => {
      people.change(TARGET.id, { platformAdmin: true });
      return { count: 1 };
    });
    expect((await (await calls()).remove()).status).toBe(404);
    expect(people.get(TARGET.id)).toMatchObject({ role: "ADMIN", platformAdmin: true });
  });

  it("losing the admin role ends the right for good", async () => {
    database({ platformAdmin: true });
    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(createJsonRequest("/api/users/x", { role: "EXPERT" }, "PUT"), params);
    expect(people.get(TARGET.id)).toMatchObject({ role: "EXPERT", platformAdmin: false });
  });

  it("nobody can give the right through the API", async () => {
    database({ platformAdmin: true }, { ...TARGET, platformAdmin: false });
    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(createJsonRequest("/api/users/x", { firstName: "Paul", platformAdmin: true }, "PUT"), params);
    expect(people.get(TARGET.id)).toMatchObject({ firstName: "Paul", platformAdmin: false });
  });

  it("every other account stays open to all admins", async () => {
    const session = { ...ADMIN_SESSION, expires: "" };
    expect(await mayManageAccount(session, { role: "ADMIN", platformAdmin: false })).toBe(true);
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("settings page", () => {
  it("opens only for platform admins", () => {
    const admin = ADMIN_SESSION.user;
    expect(pageRedirect({ ...admin, platformAdmin: true }, "/manage/chapter")).toBeNull();
    expect(pageRedirect(admin, "/manage/chapter")).toBe("/manage/actions");
    expect(pageRedirect({ ...EXPERT_TEAM_A.user, platformAdmin: true }, "/manage/chapter")).toBe("/manage/actions");
    expect(pageRedirect({ ...VOLUNTEER_SESSION.user, platformAdmin: true }, "/manage/chapter")).toBe("/manage/my-signups");
    expect(isPlatformAdmin({ ...UNKNOWN_ROLE.user, platformAdmin: true })).toBe(false);
    const { roleLabel } = labels(translator("de"), BERLIN_MITTE);
    expect(roleLabel({ role: "ADMIN", platformAdmin: true })).toBe("Plattform-Admin");
    expect(roleLabel({ role: "ADMIN", platformAdmin: false })).toBe("Admin");
    // Counts only together with the role
    expect(roleLabel({ role: "EXPERT", platformAdmin: true })).toBe("Expert*in");
    // A role this version doesn't know
    expect(roleLabel(UNKNOWN_ROLE.user)).toBe("");
  });
});
