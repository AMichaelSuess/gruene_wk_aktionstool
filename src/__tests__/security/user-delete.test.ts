/**
 * Security tests: deleting users (DELETE /api/users)
 * and admins without team memberships (POST/PUT /api/users)
 *
 * Removing someone ends their membership in the chapter. The account goes with
 * the last one: without created actions it is deleted, otherwise anonymized (GDPR:
 * personal data gone, actions stay). Admins cannot remove themselves.
 */
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, createJsonRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "./helpers";
import { fakePeople, membership } from "../people";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const people = fakePeople();
const mockPrisma = people.withModels({
  team: mockModel("team", "count"),
  passwordToken: mockModel("passwordToken", "create", "deleteMany"),
  loginToken: mockModel("loginToken", "deleteMany"),
}) satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));

const ELSEWHERE = "0197a000-0000-7000-8000-0000000000bb";
const PERSON = { id: "user-x", firstName: "Xenia", email: "x@test.de", password: "hash", sessionVersion: 1, platformAdmin: false, _count: { actions: 0 } };
const ADMIN = { ...PERSON, id: ADMIN_SESSION.user.id, email: "admin@test.de", role: "ADMIN" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.team.count.mockResolvedValue(1);
  people.reset([ADMIN, { ...PERSON, role: "EXPERT", teamIds: ["team-b"] }]);
});

async function del(id: string) {
  const { DELETE } = await import("@/app/api/users/[id]/route");
  return DELETE(createRequest(`/api/users/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
}

describe("Deleting a user", () => {
  it("EXPERT may not delete", async () => {
    await mockAuth(EXPERT_TEAM_A);
    expect((await del("user-x")).status).toBe(401);
    expect(people.all()).toHaveLength(2);
  });

  it("admin cannot delete themselves", async () => {
    await mockAuth(ADMIN_SESSION);
    expect((await del(ADMIN_SESSION.user.id)).status).toBe(400);
    expect(people.all()).toHaveLength(2);
  });

  it("404 for an unknown person, and for one of another chapter", async () => {
    await mockAuth(ADMIN_SESSION);
    people.set([ADMIN, { ...PERSON, memberships: [membership({ role: "EXPERT", chapterId: ELSEWHERE })] }]);
    for (const id of ["does-not-exist", "user-x"]) expect((await del(id)).status).toBe(404);
    expect(people.all()).toHaveLength(2);
  });

  it("without created actions the account is deleted", async () => {
    await mockAuth(ADMIN_SESSION);
    const res = await del("user-x");
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ message: "Member removed" });
    expect(people.get("user-x")).toBeNull();
    // Open login links to the address end too
    expect(mockPrisma.loginToken.deleteMany).toHaveBeenCalledWith({ where: { email: "x@test.de" } });
  });

  it("with created actions the account is anonymized and belongs to no chapter", async () => {
    await mockAuth(ADMIN_SESSION);
    people.set([ADMIN, { ...PERSON, role: "EXPERT", consentAt: new Date(), phone: "1", _count: { actions: 3 } }]);
    const res = await del("user-x");
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ message: "Member removed" });
    expect(people.get("user-x")).toMatchObject({
      firstName: "Gelöschte*r Benutzer*in",
      email: "user-x@geloescht.invalid",
      lastName: null,
      phone: null,
      signalName: null,
      locale: null,
      password: null,
      consentAt: null,
      consentVersion: null,
      lastActiveAt: null,
      sessionVersion: 2,
      memberships: [],
    });
  });

  it("someone who belongs to another chapter keeps the account there; the answer is the same", async () => {
    await mockAuth(ADMIN_SESSION);
    const elsewhere = membership({ role: "EXPERT", teamIds: ["team-z"], chapterId: ELSEWHERE });
    people.set([ADMIN, { ...PERSON, role: "EXPERT", memberships: [elsewhere] }]);
    const res = await del("user-x");
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ message: "Member removed" });
    expect(people.get("user-x")).toMatchObject({ firstName: "Xenia", email: "x@test.de", password: "hash", sessionVersion: 2, memberships: [elsewhere] });
    // Only the links to this chapter end
    expect(mockPrisma.loginToken.deleteMany.mock.calls).toEqual([[{ where: { chapterId: FIRST_CHAPTER_ID, email: "x@test.de" } }]]);
  });

  it("a volunteer elsewhere loses the password with the last chapter they manage actions in", async () => {
    await mockAuth(ADMIN_SESSION);
    people.set([ADMIN, { ...PERSON, role: "EXPERT", memberships: [membership({ role: "VOLUNTEER", chapterId: ELSEWHERE })] }]);
    await del("user-x");
    expect(people.get("user-x")).toMatchObject({ password: null, mustChangePassword: false, lastActiveAt: expect.any(Date) as Date });
  });

  it("the admin list shows volunteers, too", async () => {
    await mockAuth(ADMIN_SESSION);
    people.set([ADMIN, { ...PERSON, role: "VOLUNTEER" }]);
    const { GET } = await import("@/app/api/users/route");
    const users = (await jsonOf(await GET())) as { id: string }[];
    expect(users.map(({ id }) => id).sort()).toEqual([ADMIN.id, "user-x"].sort());
  });

  it("an expert without a team sees themselves and the admins, nobody else", async () => {
    await mockAuth({ ...EXPERT_TEAM_A, user: { ...EXPERT_TEAM_A.user, teamIds: [] } });
    people.set([ADMIN, { ...PERSON, id: EXPERT_TEAM_A.user.id, email: "me@test.de", role: "EXPERT" }, { ...PERSON, role: "EXPERT", teamIds: ["team-b"] }]);
    const { GET } = await import("@/app/api/users/route");
    const users = (await jsonOf(await GET())) as { id: string }[];
    expect(users.map(({ id }) => id).sort()).toEqual([ADMIN.id, EXPERT_TEAM_A.user.id].sort());
  });
});

describe("Admins have no team memberships", () => {
  beforeEach(() => mockAuth(ADMIN_SESSION));

  it("a new admin is created without teams, even if teams are sent", async () => {
    const { POST } = await import("@/app/api/users/route");
    const res = await POST(
      createJsonRequest("/api/users", {
        firstName: "Neue",
        lastName: "Admin",
        email: "new@test.de",
        role: "ADMIN",
        teamIds: ["team-a"],
      })
    );
    expect(res.status).toBe(201);
    expect(people.get("new@test.de")).toMatchObject({ role: "ADMIN", teamIds: [] });
  });

  it.each([
    ["whoever becomes admin loses all teams", "EXPERT", { role: "ADMIN", teamIds: ["team-a"] }, []],
    ["teams sent for existing admins are ignored", "ADMIN", { teamIds: ["team-a"] }, []],
    ["experts get the teams that are sent", "EXPERT", { teamIds: ["team-a"] }, ["team-a"]],
    ["and keep theirs if none are sent", "EXPERT", { firstName: "Neu" }, ["team-b"]],
  ] as const)("%s", async (_, role, change, teamIds) => {
    people.set([ADMIN, { ...PERSON, role, teamIds: role === "EXPERT" ? ["team-b"] : [] }]);
    expect((await put({ id: "user-x", ...change })).status).toBe(200);
    expect(people.get("user-x")).toMatchObject({ teamIds });
  });
});

async function put({ id, ...body }: { id: string } & Record<string, unknown>) {
  const { PUT } = await import("@/app/api/users/[id]/route");
  return PUT(createJsonRequest(`/api/users/${id}`, body, "PUT"), { params: Promise.resolve({ id }) });
}

describe("Admin accounts: no locking yourself out", () => {
  it("admin cannot remove their own admin role", async () => {
    await mockAuth(ADMIN_SESSION);
    const res = await put({ id: ADMIN_SESSION.user.id, role: "EXPERT" });
    expect(res.status).toBe(400);
    expect(people.get(ADMIN.id)).toMatchObject({ role: "ADMIN", active: true });
  });

  it("admin cannot deactivate themselves", async () => {
    await mockAuth(ADMIN_SESSION);
    const res = await put({ id: ADMIN_SESSION.user.id, active: false });
    expect(res.status).toBe(400);
    expect(people.get(ADMIN.id)).toMatchObject({ role: "ADMIN", active: true });
  });

  it("changing your own name is still possible", async () => {
    await mockAuth(ADMIN_SESSION);
    const res = await put({ id: ADMIN_SESSION.user.id, firstName: "Neuer", lastName: "Name", role: "ADMIN", active: true });
    expect(res.status).toBe(200);
  });
});
