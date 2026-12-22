/**
 * Sicherheitstests: Teilnahme-Limit hält auch bei gleichzeitigen Anmeldungen
 *
 * Hat eine Aktion ein Limit, laufen Zählen und Anlegen in einer Transaktion
 * mit einer Advisory-Sperre pro Aktion. Ist die Aktion inzwischen voll,
 * wird nichts angelegt und keine Bestätigung verschickt.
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
  id: "akt-1",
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
  // Stand beim ersten Lesen: noch ein Platz frei
  _count: { signups: 2 },
} satisfies MockRow<"action">;

let ipCounter = 0;
function signup(body: Record<string, unknown> = {}) {
  ipCounter++;
  return new NextRequest("http://localhost/api/signups", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": `192.0.2.${ipCounter}` },
    body: JSON.stringify({
      actionIds: ["akt-1"],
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

describe("POST /api/signups: Teilnahme-Limit", () => {
  it("Platz frei → Anlegen unter Sperre in einer Transaktion", async () => {
    tx.signup.count.mockResolvedValue(2);
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");

    const data = await jsonOf(await POST(signup()));

    expect(data.results).toEqual([{ actionId: "akt-1", success: true }]);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw.mock.calls[0][0].join("?")).toContain("pg_advisory_xact_lock");
    expect(tx.signup.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.signup.create).not.toHaveBeenCalled();
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("inzwischen voll (parallele Anmeldung war schneller) → nichts angelegt, keine Mail", async () => {
    tx.signup.count.mockResolvedValue(3);
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");

    const data = await jsonOf(await POST(signup()));

    expect(data.results).toEqual([{ actionId: "akt-1", error: API_ERRORS.actionFull, code: "actionFull" }]);
    expect(tx.signup.create).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("ohne Limit → keine Transaktion nötig", async () => {
    mockPrisma.action.findUnique.mockResolvedValue({ ...ACTION, maxParticipants: null });
    const { POST } = await import("@/app/api/signups/route");

    await POST(signup());

    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockPrisma.signup.create).toHaveBeenCalledTimes(1);
  });
});
