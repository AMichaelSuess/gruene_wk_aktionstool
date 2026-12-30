/**
 * Security tests: what experts see in the statistics and the user list
 *
 * Statistics and user list are readable for EXPERT, but limited to their own
 * teams (and actions they created themselves).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, EXPERT_TEAM_A, ADMIN_SESSION } from "./helpers";
import type { Prisma } from "@prisma/client";
import { membership } from "../people";
import { mockModel, type MockClient } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "count", "findMany"),
  signup: mockModel("signup", "count"),
  team: mockModel("team", "count", "findMany"),
  membership: mockModel("membership", "count", "findMany"),
  // The platform admins
  user: mockModel("user", "findMany"),
  district: mockModel("district", "findMany"),
  actionStatistic: mockModel("actionStatistic", "aggregate", "groupBy", "findMany"),
  actionStatisticTeam: mockModel("actionStatisticTeam", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const EXPERT_WHERE = {
  OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.action.count.mockResolvedValue(0);
  mockPrisma.action.findMany.mockResolvedValue([]);
  mockPrisma.signup.count.mockResolvedValue(0);
  mockPrisma.team.count.mockResolvedValue(0);
  mockPrisma.team.findMany.mockResolvedValue([]);
  mockPrisma.membership.count.mockResolvedValue(0);
  mockPrisma.membership.findMany.mockResolvedValue([]);
  mockPrisma.user.findMany.mockResolvedValue([]);
  mockPrisma.district.findMany.mockResolvedValue([]);
  mockPrisma.actionStatistic.aggregate.mockResolvedValue({ _sum: { signupCount: 0 } });
  mockPrisma.actionStatistic.groupBy.mockResolvedValue([]);
  mockPrisma.actionStatistic.findMany.mockResolvedValue([]);
  mockPrisma.actionStatisticTeam.findMany.mockResolvedValue([]);
});

describe("statistics (GET /api/statistics)", () => {
  it("401 without a session", async () => {
    await mockAuth(null);
    const { GET } = await import("@/app/api/statistics/route");
    expect((await GET()).status).toBe(401);
  });

  it("EXPERT: all queries are limited to own teams and own actions", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const { GET } = await import("@/app/api/statistics/route");
    expect((await GET()).status).toBe(200);

    for (const [args] of mockPrisma.action.count.mock.calls) {
      expect(args?.where?.OR).toEqual(EXPERT_WHERE.OR);
    }
    for (const [args] of mockPrisma.action.findMany.mock.calls) {
      expect(args.where).toEqual(EXPERT_WHERE);
    }
    expect(mockPrisma.signup.count.mock.calls[0][0].where).toEqual({ action: EXPERT_WHERE });
    expect(mockPrisma.team.findMany.mock.calls[0][0].where).toEqual({ id: { in: ["team-a"] } });
    const actions = mockPrisma.district.findMany.mock.calls[0][0]?.include?.actions as Prisma.District$actionsArgs;
    expect(actions.where).toEqual(EXPERT_WHERE);

    const statisticWhere = { teams: { some: { teamId: { in: ["team-a"] } } } };
    expect(mockPrisma.actionStatistic.aggregate.mock.calls[0][0].where).toEqual(statisticWhere);
    expect(mockPrisma.actionStatistic.groupBy.mock.calls[0][0].where).toEqual(statisticWhere);
    expect(mockPrisma.actionStatistic.findMany.mock.calls[0][0].where).toEqual(statisticWhere);
    expect(mockPrisma.actionStatisticTeam.findMany.mock.calls[0][0].where).toEqual({
      teamId: { in: ["team-a"] },
    });
  });

  it("ADMIN: no restriction", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/statistics/route");
    expect((await GET()).status).toBe(200);
    expect(mockPrisma.team.findMany.mock.calls[0][0].where).toEqual({});
    expect(mockPrisma.action.findMany.mock.calls[0][0].where).toEqual({});
  });

  it("the number of users counts staff, not volunteers", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/statistics/route");
    await GET();
    expect(mockPrisma.membership.count.mock.calls[0][0]?.where).toEqual({ user: { platformAdmin: false }, role: { in: ["ADMIN", "EXPERT"] } });
  });
});

describe("user list (GET /api/users)", () => {
  it("401 without a session", async () => {
    await mockAuth(null);
    const { GET } = await import("@/app/api/users/route");
    expect((await GET()).status).toBe(401);
  });

  it("EXPERT sees only active members of own teams and admins, without password hash", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const { GET } = await import("@/app/api/users/route");
    mockPrisma.membership.findMany.mockResolvedValue([
      { ...membership({ role: "EXPERT", teamIds: ["team-a"] }), user: { id: "u1", firstName: "Erna", lastName: "Beispiel", email: "erna@test.de" } },
    ]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { id: "u1", name: "Erna Beispiel", email: "erna@test.de", role: "EXPERT", active: true, platformAdmin: false, teams: [{ id: "team-a", name: "Team team-a" }] },
    ]);

    const args = mockPrisma.membership.findMany.mock.calls[0][0]!;
    expect(args.where).toEqual({
      user: { platformAdmin: false },
      active: true,
      role: { in: ["ADMIN", "EXPERT"] },
      OR: [{ role: "ADMIN" }, { userId: EXPERT_TEAM_A.user.id }, { teams: { some: { teamId: { in: ["team-a"] } } } }],
    });
    expect((args.select?.user as Prisma.UserDefaultArgs).select?.password).toBeUndefined();
    // For each person only the shared teams
    expect((args.select?.teams as Prisma.Membership$teamsArgs).where).toEqual({ teamId: { in: ["team-a"] } });
  });
});
