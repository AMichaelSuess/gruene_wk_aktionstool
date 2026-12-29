/**
 * Security tests: cron endpoint authentication
 *
 * The cron endpoint /api/cron/daily-summary sends daily summaries
 * with personal data (names, emails, phone numbers) by email.
 * It must be protected by a bearer token.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Prisma } from "@prisma/client";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

const mockPrisma = {
  chapter: mockModel("chapter", "findMany"),
  signup: mockModel("signup", "findMany"),
  action: mockModel("action", "findMany"),
  emailLog: mockModel("emailLog", "findMany", "deleteMany"),
  loginToken: mockModel("loginToken", "deleteMany"),
  passwordToken: mockModel("passwordToken", "deleteMany"),
  accountToken: mockModel("accountToken", "deleteMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  dailySummaryEmail: vi.fn(() => ({ subject: "", html: "" })),
  reminderEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const CRON_SECRET = "test-cron-secret-0123456789abcdef"; // ≥ 32 characters

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  mockPrisma.loginToken.deleteMany.mockResolvedValue({ count: 0 });
  mockPrisma.chapter.findMany.mockResolvedValue([{ id: "chapter-1" }]);
});

describe("cron endpoint protection", () => {
  it("without Authorization header → 401", async () => {
    const { POST } = await import("@/app/api/cron/daily-summary/route");

    const req = new NextRequest("http://localhost:3000/api/cron/daily-summary", {
      method: "POST",
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("with wrong bearer token → 401", async () => {
    const { POST } = await import("@/app/api/cron/daily-summary/route");

    const req = new NextRequest("http://localhost:3000/api/cron/daily-summary", {
      method: "POST",
      headers: {
        Authorization: "Bearer wrong-token",
      },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("with correct bearer token → access allowed", async () => {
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

  it("missing Bearer prefix → 401", async () => {
    const { POST } = await import("@/app/api/cron/daily-summary/route");

    const req = new NextRequest("http://localhost:3000/api/cron/daily-summary", {
      method: "POST",
      headers: {
        Authorization: CRON_SECRET, // Without "Bearer " prefix
      },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});

const CRON_ROUTES = [
  ["daily-summary", () => import("@/app/api/cron/daily-summary/route")],
  ["cleanup-signups", () => import("@/app/api/cron/cleanup-signups/route")],
  ["send-reminders", () => import("@/app/api/cron/send-reminders/route")],
] as const;

describe("cron endpoints are locked when CRON_SECRET is missing or too short", () => {
  for (const [name, load] of CRON_ROUTES) {
    it(`${name}: empty CRON_SECRET + "Bearer undefined" → 401`, async () => {
      vi.stubEnv("CRON_SECRET", "");
      const { POST } = await load();
      const req = new NextRequest(`http://localhost:3000/api/cron/${name}`, {
        method: "POST",
        headers: { Authorization: "Bearer undefined" },
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
    });

    it(`${name}: CRON_SECRET with 31 characters → 401 even with a matching token`, async () => {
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

describe("cleanup cron deletes email logs (GDPR)", () => {
  it("deletes EmailLog entries older than 7 days", async () => {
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
