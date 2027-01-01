/**
 * Security tests: 72-hour deletion of signup data (GDPR)
 *
 * - Signups are deleted 72 hours after the action ends, a statistic remains.
 * - Signups added after the first cleanup are deleted too; the existing
 *   statistic is then incremented instead of being created twice.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { NextRequest } from "next/server";
import { field } from "../fields";
import { jsonOf } from "../response";
import type { Prisma } from "@prisma/client";

const tx = {
  signup: mockModel("signup", "count", "deleteMany"),
  actionStatistic: mockModel("actionStatistic", "create", "update"),
  emailLog: mockModel("emailLog", "deleteMany"),
} satisfies MockClient;

const mockPrisma = {
  chapter: mockModel("chapter", "findMany"),
  action: mockModel("action", "findMany"),
  emailLog: mockModel("emailLog", "deleteMany"),
  loginToken: mockModel("loginToken", "deleteMany"),
  passwordToken: mockModel("passwordToken", "deleteMany"),
  accountToken: mockModel("accountToken", "deleteMany"),
  $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const CRON_SECRET = "test-cron-secret-0123456789abcdef";

const ONE_WEEK_AGO = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

function action(overrides: MockRow<"action"> = {}) {
  return {
    id: "action-1",
    date: ONE_WEEK_AGO,
    endTime: "12:00",
    districtId: "district-1",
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
  mockPrisma.chapter.findMany.mockResolvedValue([{ id: "chapter-1" }]);
  mockPrisma.emailLog.deleteMany.mockResolvedValue({ count: 0 });
  mockPrisma.loginToken.deleteMany.mockResolvedValue({ count: 0 });
  tx.signup.count.mockResolvedValue(1);
});

describe("cleanup-signups", () => {
  it("includes actions that were already cleaned up (no filter statistic: null)", async () => {
    mockPrisma.action.findMany.mockResolvedValue([]);
    await runCleanup();
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("statistic"));
  });

  it("first cleanup: create the statistic, delete the signups and email logs of the action", async () => {
    mockPrisma.action.findMany.mockResolvedValue([action()]);
    tx.signup.count.mockResolvedValue(3);

    const res = await runCleanup();
    expect(res.status).toBe(200);

    expect(tx.actionStatistic.create).toHaveBeenCalledTimes(1);
    expect(tx.actionStatistic.create.mock.calls[0][0].data).toMatchObject({ actionId: "action-1", signupCount: 3 });
    expect(tx.actionStatistic.update).not.toHaveBeenCalled();
    expect(tx.signup.deleteMany).toHaveBeenCalledWith({ where: { actionId: "action-1" } });
    expect(tx.emailLog.deleteMany).toHaveBeenCalledWith({ where: { actionId: "action-1" } });
  });

  it("late signup: increment the existing statistic and delete the signup", async () => {
    mockPrisma.action.findMany.mockResolvedValue([action({ statistic: { id: "stat-1" } })]);

    await runCleanup();

    expect(tx.actionStatistic.update).toHaveBeenCalledWith({
      where: { id: "stat-1" },
      data: { signupCount: { increment: 1 } },
    });
    expect(tx.actionStatistic.create).not.toHaveBeenCalled();
    expect(tx.signup.deleteMany).toHaveBeenCalledWith({ where: { actionId: "action-1" } });
  });

  it("deletes expired login links, but no valid ones", async () => {
    mockPrisma.action.findMany.mockResolvedValue([]);
    mockPrisma.loginToken.deleteMany.mockResolvedValue({ count: 2 });
    const before = Date.now();
    const res = await runCleanup();

    const { lt } = mockPrisma.loginToken.deleteMany.mock.calls[0][0]!.where!.expiresAt as { lt: Date };
    expect(lt.getTime()).toBeGreaterThanOrEqual(before);
    expect(lt.getTime()).toBeLessThanOrEqual(Date.now());
    expect((await jsonOf(res)).loginTokensDeleted).toBe(2);
    expect(mockPrisma.passwordToken.deleteMany.mock.calls[0][0]!.where!.expiresAt).toEqual({ lt });
    expect(mockPrisma.accountToken.deleteMany.mock.calls[0][0]!.where!.expiresAt).toEqual({ lt });
  });

  it("an action that ended only recently is not cleaned up yet", async () => {
    mockPrisma.action.findMany.mockResolvedValue([action({ date: new Date(), endTime: "23:59" })]);
    await runCleanup();
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  describe("the 72 hours count from the end in Berlin time", () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
    afterEach(() => vi.useRealTimers());

    it.each([
      ["winter time", "2026-12-10", "2026-12-13T17:00:00Z"],
      ["summer time", "2026-07-10", "2026-07-13T16:00:00Z"],
      ["the clocks go forward in between", "2026-03-27", "2026-03-30T17:00:00Z"],
      ["the clocks go back in between", "2026-10-23", "2026-10-26T16:00:00Z"],
    ])("%s", async (_, date, deadline) => {
      mockPrisma.action.findMany.mockResolvedValue([action({ date: new Date(date), endTime: "18:00" })]);

      vi.setSystemTime(new Date(deadline).getTime() - 1000);
      await runCleanup();
      expect(tx.signup.deleteMany).not.toHaveBeenCalled();

      vi.setSystemTime(new Date(deadline));
      await runCleanup();
      expect(tx.signup.deleteMany).toHaveBeenCalledTimes(1);
    });
  });

  it("an unreadable end time is logged and doesn't stop the other actions", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.action.findMany.mockResolvedValue([action({ id: "broken", endTime: "?" }), action()]);

    expect(await jsonOf(await runCleanup())).toMatchObject({ processed: 1 });

    expect(tx.signup.deleteMany.mock.calls).toEqual([[{ where: { actionId: "action-1" } }]]);
    expect(log.mock.calls.flat().join()).toContain("broken");
    log.mockRestore();
  });

  it("goes through every chapter, whatever its status; an error in one doesn't stop the others", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.chapter.findMany.mockResolvedValue([{ id: "chapter-1" }, { id: "chapter-2" }]);
    mockPrisma.action.findMany.mockRejectedValueOnce(new Error("connection lost")).mockResolvedValueOnce([action()]);

    const res = await runCleanup();

    expect(mockPrisma.chapter.findMany.mock.calls[0][0]).not.toHaveProperty(field<Prisma.ChapterFindManyArgs>("where"));
    expect(res.status).toBe(500);
    expect(await jsonOf(res)).toMatchObject({ processed: 1, deleted: 1, failedChapters: ["chapter-1"] });
    expect(mockPrisma.loginToken.deleteMany).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
