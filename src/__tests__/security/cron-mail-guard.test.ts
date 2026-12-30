/**
 * Security tests: email cron jobs don't send twice
 *
 * - A second start while a run is still going → 409
 * - Whoever already got a reminder/summary today doesn't get a second one on
 *   another run
 * - An email that wasn't sent is counted as failed, and the job answers 500
 * - Every chapter gets its turn, and an error in one doesn't stop the others
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { NextRequest } from "next/server";
import { liveChapters } from "@/lib/chapter-settings";
import { BERLIN_MITTE, LEIPZIG } from "../chapter-fixtures";
import { jsonOf } from "../response";

const mockPrisma = {
  signup: mockModel("signup", "findMany"),
  action: mockModel("action", "findMany"),
  emailLog: mockModel("emailLog", "findMany"),
  user: mockModel("user", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const sendEmail = vi.fn(async () => true);
vi.mock("@/lib/email", () => ({ sendEmail: (...a: unknown[]) => sendEmail(...(a as [])) }));
vi.mock("@/lib/email-templates", () => ({
  reminderEmail: vi.fn(() => ({ subject: "", html: "" })),
  dailySummaryEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const CRON_SECRET = "test-cron-secret-0123456789abcdef";

function cronRequest(name: string) {
  return new NextRequest(`http://localhost:3000/api/cron/${name}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${CRON_SECRET}` },
  });
}

const SIGNUP = (email: string) => ({
  email,
  firstName: "Max",
  cancelToken: "t",
  action: {
    title: "Infostand",
    date: new Date(),
    startTime: "10:00",
    endTime: "12:00",
    address: "A",
    contactName: "Lara",
    contactEmail: "lara@test.de",
    contactPhone: "030",
  },
}) satisfies MockRow<"signup">;

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  mockPrisma.user.findMany.mockResolvedValue([]);
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  vi.mocked(liveChapters).mockResolvedValue([BERLIN_MITTE]);
});

describe("send-reminders", () => {
  it("skips recipients who were already reminded in the last 12 h", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([SIGNUP("already@test.de")]);
    mockPrisma.emailLog.findMany.mockResolvedValue([{ recipientEmail: "already@test.de" }]);

    const { POST } = await import("@/app/api/cron/send-reminders/route");
    const res = await POST(cronRequest("send-reminders"));

    expect(res.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
    const { where } = mockPrisma.emailLog.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ type: "REMINDER", status: "SENT" });
  });

  it("sends to recipients without a reminder today", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([SIGNUP("new@test.de")]);
    mockPrisma.emailLog.findMany.mockResolvedValue([]);

    const { POST } = await import("@/app/api/cron/send-reminders/route");
    await POST(cronRequest("send-reminders"));

    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("an email that wasn't sent → 500, not counted as sent", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([SIGNUP("new@test.de")]);
    mockPrisma.emailLog.findMany.mockResolvedValue([]);
    sendEmail.mockResolvedValueOnce(false);

    const { POST } = await import("@/app/api/cron/send-reminders/route");
    const res = await POST(cronRequest("send-reminders"));

    expect(res.status).toBe(500);
    expect(await jsonOf(res)).toMatchObject({ emailsSent: 0, emailsFailed: 1, failedChapters: [] });
  });

  it("second start while a run is going → 409", async () => {
    let release!: (v: []) => void;
    mockPrisma.signup.findMany.mockReturnValue(new Promise((r) => (release = r)));

    const { POST } = await import("@/app/api/cron/send-reminders/route");
    const first = POST(cronRequest("send-reminders"));
    const second = await POST(cronRequest("send-reminders"));
    expect(second.status).toBe(409);

    release([]);
    expect((await first).status).toBe(200);

    // after the run ends, a new start is possible again
    mockPrisma.signup.findMany.mockResolvedValue([]);
    expect((await POST(cronRequest("send-reminders"))).status).toBe(200);
  });
});

describe("daily-summary", () => {
  it("skips contacts who already got a summary today", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([
      { ...SIGNUP("max@test.de"), actionId: "a1", lastName: "Muster", phone: null, signalName: null },
    ]);
    mockPrisma.action.findMany.mockResolvedValue([]);
    mockPrisma.emailLog.findMany.mockImplementation(async ({ where }) =>
      where?.type === "DAILY_SUMMARY" ? [{ recipientEmail: "lara@test.de" }] : []
    );

    const { POST } = await import("@/app/api/cron/daily-summary/route");
    const res = await POST(cronRequest("daily-summary"));

    expect(res.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("daily-summary that can't be sent", () => {
  it("answers 500 and counts it as failed", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([
      { ...SIGNUP("max@test.de"), actionId: "a1", lastName: "Muster", phone: null, signalName: null },
    ]);
    mockPrisma.action.findMany.mockResolvedValue([]);
    mockPrisma.emailLog.findMany.mockResolvedValue([]);
    sendEmail.mockResolvedValueOnce(false);

    const { POST } = await import("@/app/api/cron/daily-summary/route");
    const res = await POST(cronRequest("daily-summary"));

    expect(res.status).toBe(500);
    expect(await jsonOf(res)).toMatchObject({ message: "Sent 0 email(s)", emailsFailed: 1 });
  });
});

describe("several chapters", () => {
  const SECOND = { ...LEIPZIG, id: "0197a000-0000-7000-8000-0000000000bb" };
  /** Who got an email from which chapter, and how long each one had to wait */
  const sent = () => sendEmail.mock.calls.map((args) => (args as unknown as [{ chapter: { id: string }; to: string }])[0]).map(({ chapter, to }) => [chapter.id, to]);

  async function remind(chapters: (typeof SECOND)[]) {
    vi.mocked(liveChapters).mockResolvedValue(chapters);
    const waits: number[] = [];
    vi.stubGlobal("setTimeout", (work: () => void, ms: number) => {
      waits.push(ms);
      queueMicrotask(work);
    });
    try {
      const { POST } = await import("@/app/api/cron/send-reminders/route");
      return { res: await POST(cronRequest("send-reminders")), waits };
    } finally {
      vi.unstubAllGlobals();
    }
  }

  beforeEach(() => mockPrisma.emailLog.findMany.mockResolvedValue([]));

  it("each reminds its volunteers in its own name; one mail server → a pause between them", async () => {
    mockPrisma.signup.findMany.mockResolvedValueOnce([SIGNUP("a@test.de")]).mockResolvedValueOnce([SIGNUP("a@test.de"), SIGNUP("b@test.de")]);
    const { res, waits } = await remind([BERLIN_MITTE, SECOND]);
    expect(sent()).toEqual([[BERLIN_MITTE.id, "a@test.de"], [SECOND.id, "a@test.de"], [SECOND.id, "b@test.de"]]);
    expect(await jsonOf(res)).toMatchObject({ emailsSent: 3, signups: 3, failedChapters: [] });
    expect(waits).toHaveLength(2);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(25_000);
  });

  it("different mail servers → they don't wait for each other", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([SIGNUP("a@test.de")]);
    const { waits } = await remind([BERLIN_MITTE, { ...SECOND, smtpProfile: "LEIPZIG" }]);
    expect(sent()).toHaveLength(2);
    expect(waits).toEqual([]);
  });

  it("an error in one → the others get their emails, the answer is 500 and names it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.signup.findMany.mockRejectedValueOnce(new Error("broken")).mockResolvedValueOnce([SIGNUP("b@test.de")]);
    const { res } = await remind([BERLIN_MITTE, SECOND]);
    expect(sent()).toEqual([[SECOND.id, "b@test.de"]]);
    expect(res.status).toBe(500);
    expect(await jsonOf(res)).toMatchObject({ emailsSent: 1, failedChapters: [BERLIN_MITTE.id] });
    log.mockRestore();
  });
});
