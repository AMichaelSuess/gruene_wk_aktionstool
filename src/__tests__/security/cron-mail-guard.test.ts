/**
 * Sicherheitstests: Mail-Cronjobs senden nicht doppelt
 *
 * - Ein zweiter Start, während ein Lauf noch läuft → 409
 * - Wer heute schon eine Erinnerung/Übersicht bekommen hat, bekommt bei einem
 *   erneuten Lauf keine zweite
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { NextRequest } from "next/server";

const mockPrisma = {
  signup: mockModel("signup", "findMany"),
  action: mockModel("action", "findMany"),
  emailLog: mockModel("emailLog", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const sendEmail = vi.fn(async () => true);
vi.mock("@/lib/email", () => ({ sendEmail: (...a: unknown[]) => sendEmail(...(a as [])) }));
vi.mock("@/lib/email-templates", () => ({
  erinnerungsEmail: vi.fn(() => ({ subject: "", html: "" })),
  tagesUebersichtEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const CRON_SECRET = "test-cron-secret-0123456789abcdef";

function cronRequest(name: string) {
  return new NextRequest(`http://localhost:3000/api/cron/${name}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${CRON_SECRET}` },
  });
}

const ANMELDUNG = (email: string) => ({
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
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
});

describe("send-erinnerungen", () => {
  it("überspringt Empfänger, die in den letzten 12 h schon erinnert wurden", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([ANMELDUNG("schon@test.de")]);
    mockPrisma.emailLog.findMany.mockResolvedValue([{ recipientEmail: "schon@test.de" }]);

    const { POST } = await import("@/app/api/cron/send-reminders/route");
    const res = await POST(cronRequest("send-erinnerungen"));

    expect(res.status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
    const { where } = mockPrisma.emailLog.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ type: "REMINDER", status: "GESENDET" });
  });

  it("sendet an Empfänger ohne heutige Erinnerung", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([ANMELDUNG("neu@test.de")]);
    mockPrisma.emailLog.findMany.mockResolvedValue([]);

    const { POST } = await import("@/app/api/cron/send-reminders/route");
    await POST(cronRequest("send-erinnerungen"));

    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("zweiter Start während eines laufenden Laufs → 409", async () => {
    let release!: (v: []) => void;
    mockPrisma.signup.findMany.mockReturnValue(new Promise((r) => (release = r)));

    const { POST } = await import("@/app/api/cron/send-reminders/route");
    const first = POST(cronRequest("send-erinnerungen"));
    const second = await POST(cronRequest("send-erinnerungen"));
    expect(second.status).toBe(409);

    release([]);
    expect((await first).status).toBe(200);

    // nach Ende des Laufs ist ein neuer Start wieder möglich
    mockPrisma.signup.findMany.mockResolvedValue([]);
    expect((await POST(cronRequest("send-erinnerungen"))).status).toBe(200);
  });
});

describe("daily-summary", () => {
  it("überspringt Ansprechpersonen, die heute schon eine Übersicht bekommen haben", async () => {
    mockPrisma.signup.findMany.mockResolvedValue([
      { ...ANMELDUNG("max@test.de"), actionId: "a1", lastName: "Muster", phone: null, signalName: null },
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
