/**
 * Security tests: signups only for actions that have not started yet
 *
 * Signups for past actions would escape the 72-hour deletion (GDPR
 * retention period). The API must reject them, not just the UI.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { hasStarted } from "@/lib/action-time";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";
import { NextRequest } from "next/server";
import { API_ERRORS } from "@/lib/api-errors";

const mockPrisma = {
  action: mockModel("action", "findUnique"),
  signup: mockModel("signup", "create", "findUnique"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
});

describe("hasStarted (Berlin time)", () => {
  // 17.11.2026, 14:30 in Berlin (CET = UTC+1)
  const now = new Date("2026-11-17T13:30:00Z");

  it("action tomorrow → not started yet", () => {
    expect(hasStarted({ date: new Date("2026-11-18"), startTime: "09:00" }, now)).toBe(false);
  });

  it("today, start later → not started yet", () => {
    expect(hasStarted({ date: new Date("2026-11-17"), startTime: "15:00" }, now)).toBe(false);
  });

  it("today, start right now or earlier → started", () => {
    expect(hasStarted({ date: new Date("2026-11-17"), startTime: "14:30" }, now)).toBe(true);
    expect(hasStarted({ date: new Date("2026-11-17"), startTime: "10:00" }, now)).toBe(true);
  });

  it("yesterday → started", () => {
    expect(hasStarted({ date: new Date("2026-11-16"), startTime: "23:00" }, now)).toBe(true);
  });

  it("shortly after midnight Berlin time the new day already counts", () => {
    // 23:30 UTC on 17.11. = 00:30 on 18.11. in Berlin
    const afterMidnight = new Date("2026-11-17T23:30:00Z");
    expect(hasStarted({ date: new Date("2026-11-17"), startTime: "20:00" }, afterMidnight)).toBe(true);
    expect(hasStarted({ date: new Date("2026-11-18"), startTime: "08:00" }, afterMidnight)).toBe(false);
  });
});

describe("POST /api/signups: past actions", () => {
  it("signup for an action from yesterday → actionUnavailable, no signup created", async () => {
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "old",
      title: "Vorbei",
      date: new Date(Date.now() - 24 * 60 * 60 * 1000),
      startTime: "10:00",
      endTime: "12:00",
      address: "A",
      contactName: "N",
      contactEmail: "n@test.de",
      contactPhone: "030",
      maxParticipants: null,
      status: "ACTIVE",
      _count: { signups: 0 },
    });

    const { POST } = await import("@/app/api/signups/route");
    const res = await POST(
      new NextRequest("http://localhost:3000/api/signups", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.2.0.1" },
        body: JSON.stringify({
          actionIds: ["old"],
          firstName: "Max",
          lastName: "Muster",
          email: "max@test.de",
          phone: "030123456",
          privacy: true,
        }),
      })
    );

    const body = await jsonOf(res);
    expect(body.results).toEqual([{ actionId: "old", error: API_ERRORS.actionUnavailable, code: "actionUnavailable" }]);
    expect(mockPrisma.signup.create).not.toHaveBeenCalled();
  });
});
