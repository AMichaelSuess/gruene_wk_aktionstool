/**
 * Security tests: the participant limit holds even with simultaneous signups
 *
 * If an action has a limit, counting and creating run in one transaction
 * with an advisory lock per action. If the action has filled up meanwhile,
 * nothing is created and no confirmation is sent.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { API_ERRORS } from "@/lib/api-errors";

const tx = {
  $executeRaw: vi.fn<(query: TemplateStringsArray, ...values: unknown[]) => Promise<number>>(),
  signup: mockModel("signup", "count", "create"),
} satisfies MockClient;
const mockPrisma = {
  action: mockModel("action", "findUnique"),
  signup: mockModel("signup", "create", "findUnique"),
  $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const ACTION = {
  id: "act-1",
  title: "Infostand",
  date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  startTime: "10:00",
  endTime: "12:00",
  address: "Marktplatz 1",
  contactName: "Kim",
  contactEmail: "kim@example.org",
  contactPhone: "030 123",
  status: "ACTIVE",
  maxParticipants: 3,
  // State at the first read: one place still free
  _count: { signups: 2 },
} satisfies MockRow<"action">;

let ipCounter = 0;
function signup(body: Record<string, unknown> = {}) {
  ipCounter++;
  return new NextRequest("http://localhost/api/signups", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `192.0.2.${ipCounter}` },
    body: JSON.stringify({
      actionIds: ["act-1"],
      firstName: "Max",
      lastName: "Muster",
      email: "max@example.org",
      phone: "030 1234567",
      privacy: true,
      ...body,
    }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  mockPrisma.action.findUnique.mockResolvedValue(ACTION);
});

describe("POST /api/signups: participant limit", () => {
  it("place free → create under a lock in a transaction", async () => {
    const { lockUntilCommit } = await import("@/lib/chapter-db");
    tx.signup.count.mockResolvedValue(2);
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");

    const data = await jsonOf(await POST(signup()));

    expect(data.results).toEqual([{ actionId: "act-1", success: true }]);
    expect(lockUntilCommit).toHaveBeenCalledExactlyOnceWith(expect.anything(), "act-1");
    expect(tx.signup.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.signup.create).not.toHaveBeenCalled();
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("full meanwhile (a parallel signup was faster) → nothing created, no email", async () => {
    tx.signup.count.mockResolvedValue(3);
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");

    const data = await jsonOf(await POST(signup()));

    expect(data.results).toEqual([{ actionId: "act-1", error: API_ERRORS.actionFull, code: "actionFull" }]);
    expect(tx.signup.create).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("without a limit → no transaction needed", async () => {
    mockPrisma.action.findUnique.mockResolvedValue({ ...ACTION, maxParticipants: null });
    const { POST } = await import("@/app/api/signups/route");

    await POST(signup());

    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockPrisma.signup.create).toHaveBeenCalledTimes(1);
  });
});
