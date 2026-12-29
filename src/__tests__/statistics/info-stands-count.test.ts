/**
 * Statistics: an action counts exactly once as an info stand.
 *
 * After the cleanup, an action that still exists also has an
 * ActionStatistic. It then counts as an info stand only via the live data;
 * the statistic only counts once the action is deleted (actionId null).
 * The signups of both sources are added up, because the cleanup deletes the
 * archived signups from the live table.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, ADMIN_SESSION } from "../security/helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "count", "findMany"),
  signup: mockModel("signup", "count"),
  team: mockModel("team", "count", "findMany"),
  membership: mockModel("membership", "count"),
  district: mockModel("district", "findMany"),
  actionStatistic: mockModel("actionStatistic", "aggregate", "groupBy", "findMany"),
  actionStatisticTeam: mockModel("actionStatisticTeam", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const DATE = new Date("2026-11-10T00:00:00Z"); // calendar week 46

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.action.count.mockResolvedValue(0);
  mockPrisma.signup.count.mockResolvedValue(0);
  mockPrisma.team.count.mockResolvedValue(0);
  mockPrisma.membership.count.mockResolvedValue(0);
  mockPrisma.district.findMany.mockResolvedValue([]);
  mockPrisma.actionStatistic.aggregate.mockResolvedValue({ _sum: { signupCount: 5 } });
  mockPrisma.actionStatistic.groupBy.mockResolvedValue([]);

  // Team A: one existing action (cleaned up, 1 late signup) ...
  mockPrisma.team.findMany.mockResolvedValue([
    {
      id: "team-a",
      name: "Team A",
      _count: { actions: 1 },
      actions: [{ action: { _count: { signups: 1 } } }],
    },
  ]);
  mockPrisma.action.findMany.mockResolvedValue([{ date: DATE, signups: [{ id: "x" }] }]);
  // ... with a statistic (3 archived signups), plus one deleted action (2)
  mockPrisma.actionStatisticTeam.findMany.mockResolvedValue([
    { teamId: "team-a", statistic: { signupCount: 3, actionId: "action-1" } },
    { teamId: "team-a", statistic: { signupCount: 2, actionId: null } },
  ]);
  mockPrisma.actionStatistic.findMany.mockResolvedValue([
    { actionDate: DATE, signupCount: 3, actionId: "action-1" },
    { actionDate: DATE, signupCount: 2, actionId: null },
  ]);
});

describe("info stands in the statistics (GET /api/statistics)", () => {
  it("counts an existing action with a statistic only once", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.infoStandsByTeam).toEqual([{ team: "Team A", count: 2 }]);
    expect(data.signupsByTeam).toEqual([{ team: "Team A", count: 6 }]);
    expect(data.byCalendarWeek).toEqual([{ week: 46, year: 2026, infoStands: 2, signups: 6 }]);
  });
});
