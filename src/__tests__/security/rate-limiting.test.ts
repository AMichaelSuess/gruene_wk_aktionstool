/**
 * Security tests: rate limiting
 *
 * Checks that the public signup API is protected against brute-force
 * and spam attacks.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "delete", "count"),
  signup: mockModel("signup", "findMany", "create", "count"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  district: mockModel("district", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Reset the rate limit map by reloading the module
  vi.resetModules();
});

function createSignupRequest(ip: string) {
  return new NextRequest("http://localhost:3000/api/signups", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({
      actionIds: ["action-1"],
      firstName: "Max",
      lastName: "Muster",
      email: "max@test.de",
      phone: "01711234567",
      privacy: true,
    }),
  });
}

describe("rate limiting for public signups", () => {
  it("allows 10 requests per IP, blocks the 11th", async () => {
    const { POST } = await import("@/app/api/signups/route");

    // Mock: action exists and is active
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      status: "ACTIVE",
      maxParticipants: null,
      _count: { signups: 0 },
    });
    mockPrisma.signup.create.mockResolvedValue({ id: "signup-1" });

    const testIp = "192.168.1.100";

    // 10 requests should go through
    for (let i = 0; i < 10; i++) {
      const req = createSignupRequest(testIp);
      const res = await POST(req);
      expect(res.status).not.toBe(429);
    }

    // the 11th request must be blocked
    const req = createSignupRequest(testIp);
    const res = await POST(req);
    expect(res.status).toBe(429);

    const body = await jsonOf(res);
    expect(body.code).toBe("rateLimited");
  });

  it("different IPs are limited independently", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      status: "ACTIVE",
      maxParticipants: null,
      _count: { signups: 0 },
    });
    mockPrisma.signup.create.mockResolvedValue({ id: "signup-1" });

    // 10 requests from IP A
    for (let i = 0; i < 10; i++) {
      const req = createSignupRequest("10.0.0.1");
      await POST(req);
    }

    // IP B should still work
    const req = createSignupRequest("10.0.0.2");
    const res = await POST(req);
    expect(res.status).not.toBe(429);
  });
});

describe("honeypot protection against spam bots", () => {
  it("request with a filled-in honeypot field is silently accepted but not processed", async () => {
    const { POST } = await import("@/app/api/signups/route");

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.50",
      },
      body: JSON.stringify({
        actionIds: ["action-1"],
        firstName: "Bot",
        lastName: "Spam",
        email: "bot@spam.de",
        phone: "00000000",
        privacy: true,
        honeypot: "Ich bin ein Bot",  // honeypot filled in!
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200); // accepted, but...

    // ...NOTHING was written to the database
    expect(mockPrisma.signup.create).not.toHaveBeenCalled();
  });
});
