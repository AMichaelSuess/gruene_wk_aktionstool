/**
 * Security tests: what the lists of teams and districts show each role
 *
 * Only ADMIN users get the counts. Who may call which route at all:
 * route-access.test.ts. What experts read of their own teams:
 * expert-visibility.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, EXPERT_TEAM_A, ADMIN_SESSION } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockPrisma = {
  team: mockModel("team", "findMany"),
  district: mockModel("district", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

beforeEach(async () => {
  vi.clearAllMocks();
  await mockAuth(EXPERT_TEAM_A); // logged in as EXPERT
});

describe("without the counts", () => {
  it("GET /api/teams → EXPERT gets only ID and name, no counts", async () => {
    const { GET } = await import("@/app/api/teams/route");
    mockPrisma.team.findMany.mockResolvedValue([]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockPrisma.team.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: { id: true, name: true } })
    );
  });

  it("GET /api/districts → EXPERT gets no counts", async () => {
    const { GET } = await import("@/app/api/districts/route");
    mockPrisma.district.findMany.mockResolvedValue([]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockPrisma.district.findMany).toHaveBeenCalledWith({ orderBy: { number: "asc" } });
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
