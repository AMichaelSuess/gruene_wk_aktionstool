/**
 * Sicherheitstests: Cron-Endpunkt-Authentifizierung
 *
 * Der Cron-Endpunkt /api/cron/daily-summary sendet tägliche Übersichten
 * mit persönlichen Daten (Namen, E-Mails, Telefonnummern) per E-Mail.
 * Er muss durch ein Bearer-Token geschützt sein.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Prisma } from "@prisma/client";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

const mockPrisma = {
  signup: mockModel("signup", "findMany"),
  action: mockModel("action", "findMany"),
  emailLog: mockModel("emailLog", "findMany", "deleteMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  tagesUebersichtEmail: vi.fn(() => ({ subject: "", html: "" })),
  erinnerungsEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const CRON_SECRET = "test-cron-secret-0123456789abcdef"; // ≥ 32 Zeichen

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
});

describe("Cron-Endpunkt-Schutz", () => {
  it("Ohne Authorization-Header → 401", async () => {
    const { POST } = await import("@/app/api/cron/daily-summary/route");

    const req = new NextRequest("http://localhost:3000/api/cron/daily-summary", {
      method: "POST",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("Mit falschem Bearer-Token → 401", async () => {
    const { POST } = await import("@/app/api/cron/daily-summary/route");

    const req = new NextRequest("http://localhost:3000/api/cron/daily-summary", {
      method: "POST",
      headers: {
        Authorization: "Bearer falscher-token",
      },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("Mit korrektem Bearer-Token → Zugriff erlaubt", async () => {
    const { POST } = await import("@/app/api/cron/daily-summary/route");

    mockPrisma.signup.findMany.mockResolvedValue([]);
    mockPrisma.action.findMany.mockResolvedValue([]);
    mockPrisma.emailLog.findMany.mockResolvedValue([]);

    const req = new NextRequest("http://localhost:3000/api/cron/daily-summary", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CRON_SECRET}`,
      },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
  });

  it("Bearer-Prefix fehlt → 401", async () => {
    const { POST } = await import("@/app/api/cron/daily-summary/route");

    const req = new NextRequest("http://localhost:3000/api/cron/daily-summary", {
      method: "POST",
      headers: {
        Authorization: CRON_SECRET, // Ohne "Bearer " Prefix
      },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});

const CRON_ROUTES = [
  ["daily-summary", () => import("@/app/api/cron/daily-summary/route")],
  ["cleanup-anmeldungen", () => import("@/app/api/cron/cleanup-signups/route")],
  ["send-erinnerungen", () => import("@/app/api/cron/send-reminders/route")],
] as const;

describe("Cron-Endpunkte sind gesperrt, wenn CRON_SECRET fehlt oder zu kurz ist", () => {
  for (const [name, load] of CRON_ROUTES) {
    it(`${name}: CRON_SECRET leer + "Bearer undefined" → 401`, async () => {
      vi.stubEnv("CRON_SECRET", "");
      const { POST } = await load();
      const req = new NextRequest(`http://localhost:3000/api/cron/${name}`, {
        method: "POST",
        headers: { Authorization: "Bearer undefined" },
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
    });

    it(`${name}: CRON_SECRET mit 31 Zeichen → 401 auch mit passendem Token`, async () => {
      const shortSecret = "a".repeat(31);
      vi.stubEnv("CRON_SECRET", shortSecret);
      const { POST } = await load();
      const req = new NextRequest(`http://localhost:3000/api/cron/${name}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${shortSecret}` },
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
    });
  }
});

describe("Cleanup-Cron löscht Versandprotokolle (DSGVO)", () => {
  it("löscht EmailLog-Einträge, die älter als 7 Tage sind", async () => {
    const { POST } = await import("@/app/api/cron/cleanup-signups/route");

    mockPrisma.action.findMany.mockResolvedValue([]);
    mockPrisma.emailLog.deleteMany.mockResolvedValue({ count: 3 });

    const before = Date.now();
    const res = await POST(
      new NextRequest("http://localhost:3000/api/cron/cleanup-signups", {
        method: "POST",
        headers: { Authorization: `Bearer ${CRON_SECRET}` },
      })
    );

    expect(res.status).toBe(200);
    expect((await jsonOf(res)).emailLogsDeleted).toBe(3);

    const { where } = mockPrisma.emailLog.deleteMany.mock.calls[0][0];
    const cutoff = ((where?.sentAt as Prisma.DateTimeFilter).lt as Date).getTime();
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(cutoff).toBeGreaterThanOrEqual(before - sevenDays - 1000);
    expect(cutoff).toBeLessThanOrEqual(Date.now() - sevenDays);
  });
});
