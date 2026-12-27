/**
 * Security tests: deleting users (DELETE /api/users)
 * and admins without team memberships (POST/PUT /api/users)
 *
 * Without created actions the account is deleted, otherwise anonymized and
 * deactivated (GDPR: personal data gone, actions stay). Admins cannot
 * delete themselves.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcryptjs";
import { mockAuth, createRequest, createJsonRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  user: mockModel("user", "findUnique", "findMany", "delete", "update", "create"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.delete.mockResolvedValue({});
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
    expect(mockPrisma.user.delete).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("admin cannot delete themselves", async () => {
    await mockAuth(ADMIN_SESSION);
    const res = await del(ADMIN_SESSION.user.id);
    expect(res.status).toBe(400);
    expect(mockPrisma.user.delete).not.toHaveBeenCalled();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("404 for an unknown person", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue(null);
    expect((await del("does-not-exist")).status).toBe(404);
  });

  it("without created actions the account is deleted", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue({ id: "user-x", _count: { actions: 0 } });
    const res = await del("user-x");
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ anonymized: false });
    expect(mockPrisma.user.delete).toHaveBeenCalledWith({ where: { id: "user-x" } });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("with created actions the account is anonymized and deactivated", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue({ id: "user-x", _count: { actions: 3 } });
    const res = await del("user-x");
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ anonymized: true });
    expect(mockPrisma.user.delete).not.toHaveBeenCalled();

    const { where, data } = mockPrisma.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: "user-x" });
    expect(data.name).toBe("Gelöschte*r Benutzer*in");
    expect(data.email).toBe("user-x@geloescht.invalid");
    expect(data.active).toBe(false);
    expect(data.role).toBe("EXPERT");
    expect(data.teams).toEqual({ deleteMany: {} });
    // The new password is a bcrypt hash, not a known value
    expect(data.password).toMatch(/^\$2[aby]\$12\$/);
    expect(await bcrypt.compare("", data.password as string)).toBe(false);
  });

  it("anonymized accounts do not appear in the admin list", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/users/route");
    await GET();
    expect(mockPrisma.user.findMany.mock.calls[0][0].where).toEqual({
      NOT: { email: { endsWith: "@geloescht.invalid" } },
    });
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
        name: "Neue Admin",
        email: "new@test.de",
        password: "long-password-123",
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
    expect(mockPrisma.user.update.mock.calls[0][0].data.teams).toEqual({ deleteMany: {}, create: [] });
  });

  it("teams sent for existing admins are ignored", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ role: "ADMIN" });
    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(createJsonRequest("/api/users/user-x", { teamIds: ["team-a"] }, "PUT"), { params: Promise.resolve({ id: "user-x" }) });
    expect(mockPrisma.user.update.mock.calls[0][0].data.teams).toEqual({ deleteMany: {}, create: [] });
  });

  it("experts keep their teams", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ role: "EXPERT" });
    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(createJsonRequest("/api/users/user-x", { teamIds: ["team-a"] }, "PUT"), { params: Promise.resolve({ id: "user-x" }) });
    expect(mockPrisma.user.update.mock.calls[0][0].data.teams).toEqual({
      deleteMany: {},
      create: [{ teamId: "team-a" }],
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
    const res = await put({ id: ADMIN_SESSION.user.id, name: "Neuer Name", role: "ADMIN", active: true });
    expect(res.status).toBe(200);
  });
});

describe("Password reset by an admin", () => {
  it("ends all sessions of the person", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.update.mockResolvedValueOnce({ id: "user-x", password: "x", teams: [] });
    const res = await put({ id: "user-x", password: "brand-new-password" });
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update.mock.calls[0][0].data.sessionVersion).toEqual({ increment: 1 });
  });
});

