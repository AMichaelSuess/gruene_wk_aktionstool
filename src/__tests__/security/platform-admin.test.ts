/**
 * Security tests: platform admins
 *
 * They are admins of every chapter and the only ones who change its settings. No chapter can
 * change their accounts: its admins could otherwise take one over by changing its email address.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { translator } from "@/i18n/messages";
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { labels } from "@/lib/labels";
import { isPlatformAdmin, pageRedirect } from "@/lib/roles";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { ADMIN_SESSION, EXPERT_TEAM_A, UNKNOWN_ROLE, VOLUNTEER_SESSION, createJsonRequest, createRequest, mockAuth } from "./helpers";
import { fakePeople, membership, type Person } from "../people";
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
const { requirePlatformAdmin } = await import("@/lib/require-role");
const { findMember, findStoredMember, loginMethodOf, stillMember } = await import("@/lib/members");
const { addPlatformAdmin, changePlatformAdminAddress, NotPossible, removePlatformAdmin } = await import("@/lib/platform-admins");
const { sendEmail } = await import("@/lib/email");

const OTHER = "0197a000-0000-7000-8000-0000000000bb";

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

  it.each([{ role: "EXPERT" as const }, { role: "VOLUNTEER" as const }, { active: false }, { role: undefined }])("what they are in the chapter doesn't matter: %o", async (me) => {
    database({ platformAdmin: true, ...me });
    expect(await requirePlatformAdmin()).not.toBeInstanceOf(NextResponse);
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

describe("in a chapter", () => {
  const params = { params: Promise.resolve({ id: TARGET.id }) };
  async function calls() {
    const { GET, PUT, DELETE } = await import("@/app/api/users/[id]/route");
    const { POST } = await import("@/app/api/users/[id]/password-link/route");
    return {
      read: () => GET(createRequest("/api/users/x"), params),
      change: () => PUT(createJsonRequest("/api/users/x", { email: "mine@example.org", role: "VOLUNTEER", active: false }, "PUT"), params),
      remove: () => DELETE(createRequest("/api/users/x", { method: "DELETE" }), params),
      sendLink: () => POST(createRequest("/api/users/x", { method: "POST" }), params),
    };
  }

  it.each([false, true])("nobody changes, removes or emails one, whatever their membership is (by a platform admin: %s)", async (platformAdmin) => {
    for (const role of ["ADMIN", "EXPERT", "VOLUNTEER", undefined] as const) {
      const target = { ...TARGET, role, memberships: [membership({ role: "ADMIN", chapterId: OTHER })] };
      database({ platformAdmin }, target);
      const before = people.get(TARGET.id);
      for (const call of Object.values(await calls())) expect((await call()).status).toBe(404);
      expect(people.get(TARGET.id)).toEqual(before);
    }
    expect(mockPrisma.passwordToken.create).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("removing fails if the person became one in the meantime", async () => {
    database({}, { ...TARGET, platformAdmin: false });
    // Between reading the account and removing it
    mockPrisma.user.updateMany.mockImplementationOnce(async () => {
      people.change(TARGET.id, { platformAdmin: true });
      return { count: 1 };
    });
    expect((await (await calls()).remove()).status).toBe(404);
    expect(people.get(TARGET.id)).toMatchObject({ role: "ADMIN", platformAdmin: true });
  });

  it("an invitation says why it isn't needed", async () => {
    const { POST } = await import("@/app/api/users/route");
    database({});
    const res = await POST(createJsonRequest("/api/users", { firstName: "Paula", lastName: "", email: TARGET.email, role: "EXPERT", teamIds: [] }));
    expect(await jsonOf(res)).toMatchObject({ code: "isPlatformAdmin" });
  });

  it("nobody can give the right through the API", async () => {
    database({ platformAdmin: true }, { ...TARGET, platformAdmin: false });
    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(createJsonRequest("/api/users/x", { firstName: "Paul", platformAdmin: true }, "PUT"), params);
    expect(people.get(TARGET.id)).toMatchObject({ firstName: "Paul", platformAdmin: false });
  });

  it.each(["ADMIN", "EXPERT", "VOLUNTEER", undefined] as const)("experts and admins see them once in the user list, volunteers don't (membership: %s)", async (role) => {
    const { GET } = await import("@/app/api/users/route");
    database({}, { ...TARGET, role, active: false, teamIds: ["team-a"] });
    for (const session of [ADMIN_SESSION, EXPERT_TEAM_A]) {
      await mockAuth(session);
      const users = (await jsonOf(await GET())) as { id: string }[];
      expect(users.filter(({ id }) => id === TARGET.id)).toEqual([
        { id: TARGET.id, name: "Paula", email: TARGET.email, role: "ADMIN", active: true, platformAdmin: true, teams: [] },
      ]);
    }
    await mockAuth(VOLUNTEER_SESSION);
    expect((await GET()).status).toBe(403);
  });

  it("an unused account is not deleted, even as a volunteer", async () => {
    const { ONLY_VOLUNTEER } = await import("@/lib/account-cleanup");
    const count = () => mockPrisma.user.count({ where: { id: TARGET.id, ...ONLY_VOLUNTEER } });
    database({}, { ...TARGET, role: "VOLUNTEER" });
    expect(await count()).toBe(0);
    database({}, { ...TARGET, role: "VOLUNTEER", platformAdmin: false });
    expect(await count()).toBe(1);
  });
});

describe("every chapter", () => {
  const stored = (changes: Partial<Person>) => {
    people.set([{ ...TARGET, role: undefined, memberships: [], ...changes }]);
    return findMember(FIRST_CHAPTER_ID, { id: TARGET.id });
  };

  it("a platform admin is an admin in it, whatever memberships they have", async () => {
    for (const own of [{}, { role: "VOLUNTEER" as const }, { active: false, role: "ADMIN" as const }, { memberships: [membership({ role: "EXPERT", active: false, chapterId: OTHER })] }]) {
      const member = await stored(own);
      expect(member).toMatchObject({ chapterId: FIRST_CHAPTER_ID, role: "ADMIN", active: true, teamIds: [] });
      expect(loginMethodOf(member!)).toBe("password");
      expect(await findStoredMember(FIRST_CHAPTER_ID, TARGET.id)).toBeNull();
    }
    expect(await stored({ platformAdmin: false })).toBeNull();
  });

  it("a login that has started stops counting when the right begins or ends", async () => {
    for (const platformAdmin of [true, false]) {
      const member = (await stored({ role: "ADMIN", platformAdmin }))!;
      const count = () => mockPrisma.user.count({ where: { id: TARGET.id, ...stillMember(member) } });
      expect(await count()).toBe(1);
      people.change(TARGET.id, { platformAdmin: !platformAdmin });
      expect(await count()).toBe(0);
    }
  });
});

describe("the script on the server", () => {
  const OTHERS = [
    { id: "p-1", firstName: "Otto", email: "otto@example.org", platformAdmin: true, locale: "EN" },
    { id: "p-2", firstName: "Olga", email: "olga@example.org", platformAdmin: true },
  ] satisfies Person[];
  const PERSON = { ...TARGET, platformAdmin: false, password: "hash", mustChangePassword: false, sessionVersion: 1 } satisfies Person;
  const mails = () => vi.mocked(sendEmail).mock.calls.map(([{ to, html }]) => [to, html] as const);
  const recipients = () => mails().map(([to]) => to);

  it("adds someone and tells all others, each in their language", async () => {
    people.set([...OTHERS, { ...PERSON, role: "EXPERT", teamIds: ["team-a"] }]);
    expect(await addPlatformAdmin(TARGET.email)).toEqual({ sent: 2, of: 2 });
    expect(people.get(TARGET.id)).toMatchObject({ platformAdmin: true, role: "EXPERT", teamIds: [] });
    expect(recipients()).toEqual(["otto@example.org", "olga@example.org"]);
    expect(mails()[0][1]).toContain("Paula (paula@example.org) is now a platform admin");
    expect(mails()[1][1]).toContain("Paula (paula@example.org) ist jetzt Plattform-Admin");
  });

  it.each([
    ["without a password of their own", { password: null }],
    ["invited", { mustChangePassword: true }],
    ["deactivated", { active: false }],
    ["one already", { platformAdmin: true }],
  ])("doesn't add someone who is %s", async (_, change) => {
    people.set([...OTHERS, { ...PERSON, ...change }]);
    await expect(addPlatformAdmin(TARGET.email)).rejects.toThrow(NotPossible);
    await expect(addPlatformAdmin("nobody@example.org")).rejects.toThrow(NotPossible);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("removed, they are again what they are in their chapters", async () => {
    people.set([...OTHERS, { ...PERSON, platformAdmin: true, role: "EXPERT" }]);
    expect(await removePlatformAdmin(TARGET.email, false)).toEqual({ deleted: false, sent: 2, of: 2 });
    expect(people.get(TARGET.id)).toMatchObject({ platformAdmin: false, role: "EXPERT", password: "hash", sessionVersion: 2 });
    // A volunteer logs in without a password
    people.set([...OTHERS, { ...PERSON, platformAdmin: true, role: "VOLUNTEER" }]);
    await removePlatformAdmin(TARGET.email, false);
    expect(people.get(TARGET.id)).toMatchObject({ platformAdmin: false, password: null });
  });

  it("without any chapter, the account is deleted, but only if asked to", async () => {
    people.set([...OTHERS, { ...PERSON, platformAdmin: true, role: undefined, memberships: [] }]);
    await expect(removePlatformAdmin(TARGET.email, false)).rejects.toThrow("--delete-account");
    expect(people.get(TARGET.id)).toMatchObject({ platformAdmin: true });
    expect(await removePlatformAdmin(TARGET.email, true)).toMatchObject({ deleted: true });
    expect(people.get(TARGET.id)).toBeNull();
    expect(recipients()).toEqual(["otto@example.org", "olga@example.org"]);
  });

  it("never removes the last one, or someone who isn't one", async () => {
    people.set([{ ...PERSON, platformAdmin: true }, { ...PERSON, id: "u-2", email: "admin@example.org" }]);
    await expect(removePlatformAdmin(TARGET.email, true)).rejects.toThrow("last platform admin");
    await expect(removePlatformAdmin("admin@example.org", true)).rejects.toThrow("not a platform admin");
    expect(people.get(TARGET.id)).toMatchObject({ platformAdmin: true });
  });

  it("a new address ends all sessions; the old one gets an email, too", async () => {
    people.set([...OTHERS, { ...PERSON, platformAdmin: true }]);
    expect(await changePlatformAdminAddress(TARGET.email, "new@example.org")).toEqual({ sent: 2, of: 2 });
    expect(people.get(TARGET.id)).toMatchObject({ email: "new@example.org", sessionVersion: 2 });
    expect(recipients()).toEqual([TARGET.email, "otto@example.org", "olga@example.org"]);
  });
});

describe("pages of the platform", () => {
  it("opens only for platform admins", () => {
    const admin = ADMIN_SESSION.user;
    expect(pageRedirect({ ...admin, platformAdmin: true }, "/manage/platform")).toBeNull();
    expect(pageRedirect(admin, "/manage/platform")).toBe("/manage/actions");
    expect(pageRedirect({ ...EXPERT_TEAM_A.user, platformAdmin: true }, "/manage/platform")).toBe("/manage/actions");
    expect(pageRedirect({ ...VOLUNTEER_SESSION.user, platformAdmin: true }, "/manage/platform")).toBe("/manage/my-signups");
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
