/**
 * Security tests: role authorization
 *
 * Checks that EXPERT users have no access to admin endpoints.
 * Only ADMIN users may manage users, teams and statistics.
 * Read access (limited to own teams): see expert-visibility.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, createJsonRequest, EXPERT_TEAM_A, ADMIN_SESSION } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "delete", "count"),
  signup: mockModel("signup", "findMany", "create", "count"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  district: mockModel("district", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
  cancellationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  await mockAuth(EXPERT_TEAM_A); // logged in as EXPERT
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });

// GET /api/users and GET /api/statistics are allowed for EXPERT, but limited
// to their own teams: see expert-visibility.test.ts
describe("EXPERT may not access the admin user management", () => {
  it("POST /api/users → 401 for EXPERT", async () => {
    const { POST } = await import("@/app/api/users/route");
    const req = createJsonRequest("/api/users", {
      firstName: "Hacker",
      lastName: "",
      email: "hacker@test.de",
      role: "ADMIN",
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("PUT /api/users/[id] → 401 for EXPERT", async () => {
    const { PUT } = await import("@/app/api/users/[id]/route");
    const req = createJsonRequest("/api/users/admin-1", { role: "ADMIN" }, "PUT");
    const res = await PUT(req, params("admin-1"));
    expect(res.status).toBe(401);
  });

  it("DELETE /api/users/[id] → 401 for EXPERT", async () => {
    const { DELETE } = await import("@/app/api/users/[id]/route");
    const req = createRequest("/api/users/admin-1", { method: "DELETE" });
    const res = await DELETE(req, params("admin-1"));
    expect(res.status).toBe(401);
  });
});

describe("EXPERT may only read teams", () => {
  it("GET /api/teams → EXPERT gets only ID and name, no counts", async () => {
    const { GET } = await import("@/app/api/teams/route");
    mockPrisma.team.findMany.mockResolvedValue([]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockPrisma.team.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: { id: true, name: true } })
    );
  });

  it("POST /api/teams → 401 for EXPERT", async () => {
    const { POST } = await import("@/app/api/teams/route");
    const req = createJsonRequest("/api/teams", { name: "Neues Team" });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("PUT /api/teams/[id] → 401 for EXPERT", async () => {
    const { PUT } = await import("@/app/api/teams/[id]/route");
    const req = createJsonRequest("/api/teams/team-1", { name: "Umbenannt" }, "PUT");
    const res = await PUT(req, params("team-1"));
    expect(res.status).toBe(401);
  });

  it("DELETE /api/teams/[id] → 401 for EXPERT", async () => {
    const { DELETE } = await import("@/app/api/teams/[id]/route");
    const req = createRequest("/api/teams/team-1", { method: "DELETE" });
    const res = await DELETE(req, params("team-1"));
    expect(res.status).toBe(401);
  });
});

describe("EXPERT may not access other admin endpoints", () => {
  it("GET /api/districts → EXPERT gets no counts", async () => {
    const { GET } = await import("@/app/api/districts/route");
    mockPrisma.district.findMany.mockResolvedValue([]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockPrisma.district.findMany).toHaveBeenCalledWith({ orderBy: { number: "asc" } });
  });

  it("PUT /api/districts/[id] → 401 for EXPERT", async () => {
    const { PUT } = await import("@/app/api/districts/[id]/route");
    const req = createJsonRequest("/api/districts/district-1", { name: "Neu", number: 1 }, "PUT");
    const res = await PUT(req, params("district-1"));
    expect(res.status).toBe(401);
  });

  it("GET /api/statistics/export → 401 for EXPERT", async () => {
    const { GET } = await import("@/app/api/statistics/export/route");
    const res = await GET(createRequest("/api/statistics/export"));
    expect(res.status).toBe(401);
  });

  it("DELETE /api/actions/[id] → 403 for EXPERT, nothing deleted", async () => {
    const { DELETE } = await import("@/app/api/actions/[id]/route");
    const req = createRequest("/api/actions/action-1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "action-1" }) });
    expect(res.status).toBe(403);
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
  });
});

describe("no access to admin endpoints without login", () => {
  it("GET /api/statistics/export → 401", async () => {
    await mockAuth(null);
    const stats = await import("@/app/api/statistics/export/route");
    expect((await stats.GET(createRequest("/api/statistics/export"))).status).toBe(401);
  });

  it("GET /api/districts is public, but without counts", async () => {
    await mockAuth(null);
    const { GET } = await import("@/app/api/districts/route");
    mockPrisma.district.findMany.mockResolvedValue([]);
    expect((await GET()).status).toBe(200);
    expect(mockPrisma.district.findMany).toHaveBeenCalledWith({ orderBy: { number: "asc" } });
  });
});

describe("ADMIN gets the counts for the administration", () => {
  it("GET /api/teams and /api/districts → with number of members/teams and actions", async () => {
    await mockAuth(ADMIN_SESSION);
    const teams = await import("@/app/api/teams/route");
    const districts = await import("@/app/api/districts/route");
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.district.findMany.mockResolvedValue([]);

    expect((await teams.GET()).status).toBe(200);
    expect((await districts.GET()).status).toBe(200);
    expect(mockPrisma.team.findMany.mock.calls[0][0]?.include?._count).toBeTruthy();
    expect(mockPrisma.district.findMany.mock.calls[0][0]?.include?._count).toBeTruthy();
  });
});
