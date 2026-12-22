/**
 * Sicherheitstests: Was Expert*innen in Statistik und Benutzerliste sehen
 *
 * Statistik und Benutzerliste sind fuer EXPERT lesbar, aber auf die eigenen
 * Teams (und selbst angelegte Aktionen) eingeschraenkt.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, EXPERT_TEAM_A, ADMIN_SESSION } from "./helpers";
import type { Prisma } from "@prisma/client";
import { mockModel } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  aktion: mockModel("aktion", "count", "findMany"),
  anmeldung: mockModel("anmeldung", "count"),
  team: mockModel("team", "count", "findMany"),
  user: mockModel("user", "count", "findMany"),
  wahlkreis: mockModel("wahlkreis", "findMany"),
  aktionStatistik: mockModel("aktionStatistik", "aggregate", "groupBy", "findMany"),
  aktionStatistikTeam: mockModel("aktionStatistikTeam", "findMany"),
};
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const EXPERT_WHERE = {
  OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.aktion.count.mockResolvedValue(0);
  mockPrisma.aktion.findMany.mockResolvedValue([]);
  mockPrisma.anmeldung.count.mockResolvedValue(0);
  mockPrisma.team.count.mockResolvedValue(0);
  mockPrisma.team.findMany.mockResolvedValue([]);
  mockPrisma.user.count.mockResolvedValue(0);
  mockPrisma.user.findMany.mockResolvedValue([]);
  mockPrisma.wahlkreis.findMany.mockResolvedValue([]);
  mockPrisma.aktionStatistik.aggregate.mockResolvedValue({ _sum: { anmeldungenCount: 0 } });
  mockPrisma.aktionStatistik.groupBy.mockResolvedValue([]);
  mockPrisma.aktionStatistik.findMany.mockResolvedValue([]);
  mockPrisma.aktionStatistikTeam.findMany.mockResolvedValue([]);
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

    for (const [args] of mockPrisma.aktion.count.mock.calls) {
      expect(args?.where?.OR).toEqual(EXPERT_WHERE.OR);
    }
    for (const [args] of mockPrisma.aktion.findMany.mock.calls) {
      expect(args.where).toEqual(EXPERT_WHERE);
    }
    expect(mockPrisma.anmeldung.count.mock.calls[0][0].where).toEqual({ aktion: EXPERT_WHERE });
    expect(mockPrisma.team.findMany.mock.calls[0][0].where).toEqual({ id: { in: ["team-a"] } });
    const aktionen = mockPrisma.wahlkreis.findMany.mock.calls[0][0]?.include?.aktionen as Prisma.Wahlkreis$aktionenArgs;
    expect(aktionen.where).toEqual(EXPERT_WHERE);

    const statistikWhere = { teams: { some: { teamId: { in: ["team-a"] } } } };
    expect(mockPrisma.aktionStatistik.aggregate.mock.calls[0][0].where).toEqual(statistikWhere);
    expect(mockPrisma.aktionStatistik.groupBy.mock.calls[0][0].where).toEqual(statistikWhere);
    expect(mockPrisma.aktionStatistik.findMany.mock.calls[0][0].where).toEqual(statistikWhere);
    expect(mockPrisma.aktionStatistikTeam.findMany.mock.calls[0][0].where).toEqual({
      teamId: { in: ["team-a"] },
    });
  });

  it("ADMIN: keine Einschraenkung", async () => {
    await mockAuth(ADMIN_SESSION);
    const { GET } = await import("@/app/api/statistics/route");
    expect((await GET()).status).toBe(200);
    expect(mockPrisma.team.findMany.mock.calls[0][0].where).toEqual({});
    expect(mockPrisma.aktion.findMany.mock.calls[0][0].where).toEqual({});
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
