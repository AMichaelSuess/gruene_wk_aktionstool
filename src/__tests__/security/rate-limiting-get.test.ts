/**
 * Security tests: rate limiting for public GET endpoints (SEC-05)
 *
 * Checks that GET /api/actions and GET /api/actions/[id]
 * are protected against systematic data harvesting.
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

vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null), // No logged-in user (public endpoint)
}));

vi.mock("@/lib/geocoding", () => ({
  geocodeAddress: vi.fn(),
}));

vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
  cancellationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Reset the rate limit map by reloading the module
  vi.resetModules();
});

function createGetRequest(url: string, ip: string): NextRequest {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: "GET",
    headers: {
      "x-forwarded-for": ip,
    },
  });
}

describe("rate limiting: GET /api/actions (SEC-05)", () => {
  it("Test 1: allows 60 requests per IP — no 429 under normal use", async () => {
    const { GET } = await import("@/app/api/actions/route");

    mockPrisma.action.findMany.mockResolvedValue([]);

    const testIp = "192.168.1.10";

    // 60 requests should go through
    for (let i = 0; i < 60; i++) {
      const req = createGetRequest("/api/actions", testIp);
      const res = await GET(req);
      expect(res.status).not.toBe(429);
    }
  });

  it("Test 2: blocks the 61st request from the same IP with 429 and rateLimited", async () => {
    const { GET } = await import("@/app/api/actions/route");

    mockPrisma.action.findMany.mockResolvedValue([]);

    const testIp = "192.168.1.20";

    // let 60 requests through
    for (let i = 0; i < 60; i++) {
      const req = createGetRequest("/api/actions", testIp);
      await GET(req);
    }

    // 61st request must be blocked
    const req = createGetRequest("/api/actions", testIp);
    const res = await GET(req);
    expect(res.status).toBe(429);

    const body = await jsonOf(res);
    expect(body.code).toBe("rateLimited");
  });

  it("Test 6: different IPs are limited independently", async () => {
    const { GET } = await import("@/app/api/actions/route");

    mockPrisma.action.findMany.mockResolvedValue([]);

    // let 60 requests from IP A through (rate limit reached)
    for (let i = 0; i < 60; i++) {
      const req = createGetRequest("/api/actions", "10.0.0.1");
      await GET(req);
    }

    // IP B should still work
    const req = createGetRequest("/api/actions", "10.0.0.2");
    const res = await GET(req);
    expect(res.status).not.toBe(429);
  });
});

describe("rate limiting: GET /api/actions/[id] (SEC-05)", () => {
  it("Test 3: allows 30 requests per IP — no 429 under normal use", async () => {
    const { GET } = await import("@/app/api/actions/[id]/route");

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      title: "Test Aktion",
      category: "OTHER",
      contactName: "Test Person",
      district: { id: "district-1", name: "Mitte", number: 1 },
      teams: [],
      _count: { signups: 0 },
    });

    const testIp = "192.168.1.30";

    // 30 requests should go through
    for (let i = 0; i < 30; i++) {
      const req = createGetRequest("/api/actions/action-1", testIp);
      const res = await GET(req, { params: Promise.resolve({ id: "action-1" }) });
      expect(res.status).not.toBe(429);
    }
  });

  it("Test 4: blocks the 31st request from the same IP with 429 and rateLimited", async () => {
    const { GET } = await import("@/app/api/actions/[id]/route");

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      title: "Test Aktion",
      category: "OTHER",
      contactName: "Test Person",
      district: { id: "district-1", name: "Mitte", number: 1 },
      teams: [],
      _count: { signups: 0 },
    });

    const testIp = "192.168.1.40";

    // let 30 requests through
    for (let i = 0; i < 30; i++) {
      const req = createGetRequest("/api/actions/action-1", testIp);
      await GET(req, { params: Promise.resolve({ id: "action-1" }) });
    }

    // 31st request must be blocked
    const req = createGetRequest("/api/actions/action-1", testIp);
    const res = await GET(req, { params: Promise.resolve({ id: "action-1" }) });
    expect(res.status).toBe(429);

    const body = await jsonOf(res);
    expect(body.code).toBe("rateLimited");
  });

  it("Test 5: rate limit window expires — new requests are allowed again", async () => {
    const { GET } = await import("@/app/api/actions/[id]/route");

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      title: "Test Aktion",
      category: "OTHER",
      contactName: "Test Person",
      district: { id: "district-1", name: "Mitte", number: 1 },
      teams: [],
      _count: { signups: 0 },
    });

    const testIp = "192.168.1.50";
    const originalDateNow = Date.now;

    try {
      // Set the first point in time
      let mockTime = 1000000;
      Date.now = vi.fn(() => mockTime);

      // let 30 requests through (limit reached)
      for (let i = 0; i < 30; i++) {
        const req = createGetRequest("/api/actions/action-1", testIp);
        await GET(req, { params: Promise.resolve({ id: "action-1" }) });
      }

      // 31st blocked
      const req31 = createGetRequest("/api/actions/action-1", testIp);
      const res31 = await GET(req31, { params: Promise.resolve({ id: "action-1" }) });
      expect(res31.status).toBe(429);

      // Fast-forward time by 2 minutes (> RATE_WINDOW = 60 seconds)
      mockTime += 2 * 60 * 1000;

      // Now a request should be allowed again
      const reqAfterReset = createGetRequest("/api/actions/action-1", testIp);
      const resAfterReset = await GET(reqAfterReset, {
        params: Promise.resolve({ id: "action-1" }),
      });
      expect(resAfterReset.status).not.toBe(429);
    } finally {
      Date.now = originalDateNow;
    }
  });
});
