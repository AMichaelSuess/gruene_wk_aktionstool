/**
 * Sicherheitstests: Was Expert*innen in Statistik und Benutzerliste sehen
 *
 * Statistik und Benutzerliste sind fuer EXPERT lesbar, aber auf die eigenen
 * Teams (und selbst angelegte Aktionen) eingeschraenkt.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, EXPERT_TEAM_A, ADMIN_SESSION } from "./helpers";
import type { Prisma } from "@prisma/client";
import { mockModel, type MockClient } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "count", "findMany"),
  signup: mockModel("signup", "count"),
  team: mockModel("team", "count", "findMany"),
  user: mockModel("user", "count", "findMany"),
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
  mockPrisma.user.count.mockResolvedValue(0);
  mockPrisma.user.findMany.mockResolvedValue([]);
  mockPrisma.district.findMany.mockResolvedValue([]);
  mockPrisma.actionStatistic.aggregate.mockResolvedValue({ _sum: { signupCount: 0 } });
  mockPrisma.actionStatistic.groupBy.mockResolvedValue([]);
  mockPrisma.actionStatistic.findMany.mockResolvedValue([]);
  mockPrisma.actionStatisticTeam.findMany.mockResolvedValue([]);
});

describe("Statistik (GET /api/statistics)", () => {
  it("401 ohne Sitzung", async () => {
    await mockAuth(null);
    const { GET } = await import("@/app/api/statistics/route");
    expect((await GET()).status).toBe(401);
  });

  it("EXPERT: alle Abfragen sind auf eigene Teams und eigene Aktionen eingeschraenkt", async () => {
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
    const aktionen = mockPrisma.district.findMany.mock.calls[0][0]?.include?.actions as Prisma.District$actionsArgs;
    expect(aktionen.where).toEqual(EXPERT_WHERE);

    const statistikWhere = { teams: { some: { teamId: { in: ["team-a"] } } } };
    expect(mockPrisma.actionStatistic.aggregate.mock.calls[0][0].where).toEqual(statistikWhere);
    expect(mockPrisma.actionStatistic.groupBy.mock.calls[0][0].where).toEqual(statistikWhere);
    expect(mockPrisma.actionStatistic.findMany.mock.calls[0][0].where).toEqual(statistikWhere);
    expect(mockPrisma.actionStatisticTeam.findMany.mock.calls[0][0].where).toEqual({
      teamId: { in: ["team-a"] },
    });
  });

  it("ADMIN: keine Einschraenkung", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/statistics/route");
    expect((await GET()).status).toBe(200);
    expect(mockPrisma.team.findMany.mock.calls[0][0].where).toEqual({});
    expect(mockPrisma.action.findMany.mock.calls[0][0].where).toEqual({});
  });
});

describe("Benutzerliste (GET /api/users)", () => {
  it("401 ohne Sitzung", async () => {
    await mockAuth(null);
    const { GET } = await import("@/app/api/users/route");
    expect((await GET()).status).toBe(401);
  });

  it("EXPERT sieht nur aktive Mitglieder eigener Teams und Admins, ohne Passwort-Hash", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const { GET } = await import("@/app/api/users/route");
    expect((await GET()).status).toBe(200);

    const args = mockPrisma.user.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      active: true,
      NOT: { email: { endsWith: "@geloescht.invalid" } },
      OR: [{ role: "ADMIN" }, { teams: { some: { teamId: { in: ["team-a"] } } } }],
    });
    expect(args.select?.password).toBeUndefined();
    // Bei jeder Person nur die gemeinsamen Teams
    expect((args.select?.teams as Prisma.User$teamsArgs).where).toEqual({ teamId: { in: ["team-a"] } });
  });
});
