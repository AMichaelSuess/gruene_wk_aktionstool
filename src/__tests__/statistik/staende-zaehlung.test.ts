/**
 * Statistik: Eine Aktion zaehlt genau einmal als Stand.
 *
 * Nach der Bereinigung hat eine Aktion, die es noch gibt, zusaetzlich eine
 * AktionStatistik. Als Stand zaehlt sie dann nur ueber die Live-Daten; die
 * Statistik zaehlt nur noch, wenn die Aktion geloescht ist (aktionId null).
 * Die Anmeldungen beider Quellen werden addiert, weil die Bereinigung die
 * archivierten Anmeldungen aus der Live-Tabelle loescht.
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
  user: mockModel("user", "count"),
  district: mockModel("district", "findMany"),
  actionStatistic: mockModel("actionStatistic", "aggregate", "groupBy", "findMany"),
  actionStatisticTeam: mockModel("actionStatisticTeam", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const DATUM = new Date("2026-11-10T00:00:00Z"); // KW 46

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.action.count.mockResolvedValue(0);
  mockPrisma.signup.count.mockResolvedValue(0);
  mockPrisma.team.count.mockResolvedValue(0);
  mockPrisma.user.count.mockResolvedValue(0);
  mockPrisma.district.findMany.mockResolvedValue([]);
  mockPrisma.actionStatistic.aggregate.mockResolvedValue({ _sum: { signupCount: 5 } });
  mockPrisma.actionStatistic.groupBy.mockResolvedValue([]);

  // Team A: eine bestehende Aktion (bereinigt, 1 spaete Anmeldung) ...
  mockPrisma.team.findMany.mockResolvedValue([
    {
      id: "team-a",
      name: "Team A",
      _count: { actions: 1 },
      actions: [{ action: { _count: { signups: 1 } } }],
    },
  ]);
  mockPrisma.action.findMany.mockResolvedValue([{ date: DATUM, signups: [{ id: "x" }] }]);
  // ... mit Statistik (3 archivierte Anmeldungen), plus eine geloeschte Aktion (2)
  mockPrisma.actionStatisticTeam.findMany.mockResolvedValue([
    { teamId: "team-a", statistic: { signupCount: 3, actionId: "aktion-1" } },
    { teamId: "team-a", statistic: { signupCount: 2, actionId: null } },
  ]);
  mockPrisma.actionStatistic.findMany.mockResolvedValue([
    { actionDate: DATUM, signupCount: 3, actionId: "aktion-1" },
    { actionDate: DATUM, signupCount: 2, actionId: null },
  ]);
});

describe("Staende in der Statistik (GET /api/statistics)", () => {
  it("zaehlt eine bestehende Aktion mit Statistik nur einmal", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.staendeByTeam).toEqual([{ team: "Team A", count: 2 }]);
    expect(data.anmeldungenByTeam).toEqual([{ team: "Team A", count: 6 }]);
    expect(data.byKalenderwoche).toEqual([{ kw: 46, year: 2026, staende: 2, anmeldungen: 6 }]);
  });
});
