/**
 * Security tests: deleting users (DELETE /api/users)
 * and admins without team memberships (POST/PUT /api/users)
 *
 * Without created actions the account is deleted, otherwise anonymized and
 * deactivated (GDPR: personal data gone, actions stay). Admins cannot
 * delete themselves.
 */
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, createJsonRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  team: mockModel("team", "count"),
  user: mockModel("user", "findUnique", "findMany", "deleteMany", "update", "updateMany", "create"),
  userTeam: mockModel("userTeam", "deleteMany"),
  passwordToken: mockModel("passwordToken", "deleteMany"),
  loginToken: mockModel("loginToken", "deleteMany"),
  $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>): Promise<unknown> => run(mockPrisma)),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));

beforeEach(() => {
  mockPrisma.team.count.mockResolvedValue(1);
  vi.clearAllMocks();
  mockPrisma.user.deleteMany.mockResolvedValue({ count: 1 });
  mockPrisma.user.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.user.update.mockResolvedValue({});
  mockPrisma.user.findMany.mockResolvedValue([]);
});

async function del(id: string) {
  const { DELETE } = await import("@/app/api/users/[id]/route");
  return DELETE(createRequest(`/api/users/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
}

describe("Deleting a user", () => {
  it("EXPERT may not delete", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const res = await del("user-x");
    expect(res.status).toBe(401);
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.user.updateMany).not.toHaveBeenCalled();
  });

  it("admin cannot delete themselves", async () => {
    await mockAuth(ADMIN_SESSION);
    const res = await del(ADMIN_SESSION.user.id);
    expect(res.status).toBe(400);
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.user.updateMany).not.toHaveBeenCalled();
  });

  it("404 for an unknown person", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue(null);
    expect((await del("does-not-exist")).status).toBe(404);
  });

  it("without created actions the account is deleted", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue({ id: "user-x", email: "x@test.de", role: "EXPERT", _count: { actions: 0 } });
    const res = await del("user-x");
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ anonymized: false });
    expect(mockPrisma.user.deleteMany).toHaveBeenCalledWith({ where: { id: "user-x" } });
    // Open login links to the address end too
    expect(mockPrisma.loginToken.deleteMany).toHaveBeenCalledWith({ where: { email: "x@test.de" } });
    expect(mockPrisma.user.updateMany).not.toHaveBeenCalled();
  });

  it("with created actions the account is anonymized and deactivated", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue({ id: "user-x", email: "x@test.de", role: "EXPERT", _count: { actions: 3 } });
    const res = await del("user-x");
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ anonymized: true });
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();

    const { where, data } = mockPrisma.user.updateMany.mock.calls[0][0];
    expect(where).toEqual({ id: "user-x" });
    expect(data.firstName).toBe("Gelöschte*r Benutzer*in");
    expect(data.email).toBe("user-x@geloescht.invalid");
    expect(data.active).toBe(false);
    expect(data.role).toBe("EXPERT");
    expect(mockPrisma.userTeam.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-x" } });
    expect(mockPrisma.passwordToken.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-x" } });
    // Staff without a password can't log in
    expect(data.password).toBeNull();
    expect(data).toMatchObject({ consentAt: null, consentVersion: null, lastActiveAt: null });
    expect(data).toMatchObject({ lastName: null, phone: null, signalName: null });
  });

  it("the admin list shows staff, volunteers only on request, never anonymized accounts", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/users/route");
    const NOT = { email: { endsWith: "@geloescht.invalid" } };
    for (const query of ["", "?group=staff", "?group=nonsense"]) {
      mockPrisma.user.findMany.mockClear();
      await GET(createRequest(`/api/users${query}`));
      expect(mockPrisma.user.findMany.mock.calls[0][0].where).toEqual({ role: { in: ["ADMIN", "EXPERT"] }, NOT });
    }
    mockPrisma.user.findMany.mockClear();
    await GET(createRequest("/api/users?group=volunteers"));
    expect(mockPrisma.user.findMany.mock.calls[0][0].where).toEqual({ role: "VOLUNTEER", NOT });
  });
});

describe("Admins have no team memberships", () => {
  beforeEach(async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.update.mockResolvedValue({ id: "user-x", password: "h", teams: [] });
    mockPrisma.user.create.mockResolvedValue({ id: "user-x", password: "h", role: "ADMIN", teams: [] });
  });

  it("a new admin is created without teams, even if teams are sent", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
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
    expect(mockPrisma.user.create.mock.calls[0][0].data.teams).toEqual({ create: [] });
  });

  it("whoever becomes admin loses all team memberships", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ role: "EXPERT" });
    const { PUT } = await import("@/app/api/users/[id]/route");
    const res = await PUT(
      createJsonRequest("/api/users/user-x", { role: "ADMIN", teamIds: ["team-a"] }, "PUT"), { params: Promise.resolve({ id: "user-x" }) }
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update.mock.calls[0][0].data.teams).toEqual({ deleteMany: { chapterId: FIRST_CHAPTER_ID }, create: [] });
  });

  it("teams sent for existing admins are ignored", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ role: "ADMIN" });
    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(createJsonRequest("/api/users/user-x", { teamIds: ["team-a"] }, "PUT"), { params: Promise.resolve({ id: "user-x" }) });
    expect(mockPrisma.user.update.mock.calls[0][0].data.teams).toEqual({ deleteMany: { chapterId: FIRST_CHAPTER_ID }, create: [] });
  });

  it("experts keep their teams", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ role: "EXPERT" });
    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(createJsonRequest("/api/users/user-x", { teamIds: ["team-a"] }, "PUT"), { params: Promise.resolve({ id: "user-x" }) });
    expect(mockPrisma.user.update.mock.calls[0][0].data.teams).toEqual({
      deleteMany: { chapterId: FIRST_CHAPTER_ID },
      create: [{ team: { connect: { id: "team-a", chapterId: FIRST_CHAPTER_ID } } }],
    });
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
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("admin cannot deactivate themselves", async () => {
    await mockAuth(ADMIN_SESSION);
    const res = await put({ id: ADMIN_SESSION.user.id, active: false });
    expect(res.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("changing your own name is still possible", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.update.mockResolvedValueOnce({ id: ADMIN_SESSION.user.id, password: "x", teams: [] });
    const res = await put({ id: ADMIN_SESSION.user.id, firstName: "Neuer", lastName: "Name", role: "ADMIN", active: true });
    expect(res.status).toBe(200);
  });
});
