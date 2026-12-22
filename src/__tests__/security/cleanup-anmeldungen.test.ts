/**
 * Sicherheitstests: 72-h-Löschung der Anmeldedaten (DSGVO)
 *
 * - Anmeldungen werden 72 h nach Aktionsende gelöscht, eine Statistik bleibt.
 * - Auch Anmeldungen, die nach der ersten Bereinigung noch dazukamen, werden
 *   gelöscht; die vorhandene Statistik wird dann hochgezählt statt doppelt angelegt.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { NextRequest } from "next/server";
import { field } from "../fields";
import type { Prisma } from "@prisma/client";

const tx = {
  signup: mockModel("signup", "count", "deleteMany"),
  actionStatistic: mockModel("actionStatistic", "create", "update"),
  emailLog: mockModel("emailLog", "deleteMany"),
} satisfies MockClient;

const mockPrisma = {
  action: mockModel("action", "findMany"),
  emailLog: mockModel("emailLog", "deleteMany"),
  $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const CRON_SECRET = "test-cron-secret-0123456789abcdef";

const VOR_EINER_WOCHE = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

function aktion(overrides: MockRow<"action"> = {}) {
  return {
    id: "aktion-1",
    date: VOR_EINER_WOCHE,
    endTime: "12:00",
    districtId: "wk-1",
    statistic: null,
    teams: [{ teamId: "team-a" }],
    _count: { signups: 1 },
    ...overrides,
  } satisfies MockRow<"action">;
}

async function runCleanup() {
  const { POST } = await import("@/app/api/cron/cleanup-signups/route");
  return POST(
    new NextRequest("http://localhost:3000/api/cron/cleanup-signups", {
      method: "POST",
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
    })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  mockPrisma.emailLog.deleteMany.mockResolvedValue({ count: 0 });
  tx.signup.count.mockResolvedValue(1);
});

describe("cleanup-anmeldungen", () => {
  it("bezieht auch bereits bereinigte Aktionen ein (kein Filter statistik: null)", async () => {
    mockPrisma.action.findMany.mockResolvedValue([]);
    await runCleanup();
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("statistic"));
  });

  it("erste Bereinigung: Statistik anlegen, Anmeldungen und Versandprotokolle der Aktion löschen", async () => {
    mockPrisma.action.findMany.mockResolvedValue([aktion()]);
    tx.signup.count.mockResolvedValue(3);

    const res = await runCleanup();
    expect(res.status).toBe(200);

    expect(tx.actionStatistic.create).toHaveBeenCalledTimes(1);
    expect(tx.actionStatistic.create.mock.calls[0][0].data).toMatchObject({ actionId: "aktion-1", signupCount: 3 });
    expect(tx.actionStatistic.update).not.toHaveBeenCalled();
    expect(tx.signup.deleteMany).toHaveBeenCalledWith({ where: { actionId: "aktion-1" } });
    expect(tx.emailLog.deleteMany).toHaveBeenCalledWith({ where: { actionId: "aktion-1" } });
  });

  it("nachträgliche Anmeldung: vorhandene Statistik hochzählen und Anmeldung löschen", async () => {
    mockPrisma.action.findMany.mockResolvedValue([aktion({ statistic: { id: "stat-1" } })]);

    await runCleanup();

    expect(tx.actionStatistic.update).toHaveBeenCalledWith({
      where: { id: "stat-1" },
      data: { signupCount: { increment: 1 } },
    });
    expect(tx.actionStatistic.create).not.toHaveBeenCalled();
    expect(tx.signup.deleteMany).toHaveBeenCalledWith({ where: { actionId: "aktion-1" } });
  });

  it("Aktion, die erst vor kurzem endete, wird noch nicht bereinigt", async () => {
    mockPrisma.action.findMany.mockResolvedValue([aktion({ date: new Date(), endTime: "23:59" })]);
    await runCleanup();
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });
});
