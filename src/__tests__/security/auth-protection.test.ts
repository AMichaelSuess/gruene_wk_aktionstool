/**
 * Security tests: authentication protection
 *
 * Checks that all protected API endpoints reject unauthenticated
 * requests with status 401.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, createJsonRequest } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

// Mocks for auth and Prisma
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "delete", "count"),
  signup: mockModel("signup", "findMany", "create", "count"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  district: mockModel("district", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/geocoding", () => ({
  geocodeAddress: vi.fn(),
}));

vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
  cancellationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  await mockAuth(null); // No authenticated user
});

describe("authentication protection: signups (personal data)", () => {
  it("GET /api/actions/[id]/signups → 401 without auth", async () => {
    const { GET } = await import("@/app/api/actions/[id]/signups/route");
    const req = createRequest("/api/actions/test-id/signups");
    const res = await GET(req, { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(401);
    const body = await jsonOf(res);
    expect(body.error).toBeDefined();
  });

  it("GET /api/signups/export → 401 without auth", async () => {
    const { GET } = await import("@/app/api/signups/export/route");
    const req = createRequest("/api/signups/export?format=xlsx");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });
});

describe("authentication protection: action management", () => {
  it("POST /api/actions → 401 without auth", async () => {
    const { POST } = await import("@/app/api/actions/route");
    const req = createJsonRequest("/api/actions", { title: "Test" });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("PUT /api/actions/[id] → 401 without auth", async () => {
    const { PUT } = await import("@/app/api/actions/[id]/route");
    const req = createJsonRequest("/api/actions/test-id", { title: "Test" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(401);
  });

  it("DELETE /api/actions/[id] → 401 without auth", async () => {
    const { DELETE } = await import("@/app/api/actions/[id]/route");
    const req = createRequest("/api/actions/test-id", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "test-id" }) });
    expect(res.status).toBe(401);
  });

  it("PATCH /api/actions → 401 without auth", async () => {
    const { PATCH } = await import("@/app/api/actions/route");
    const req = createJsonRequest(
      "/api/actions",
      { ids: ["test-id"], category: "CANVASSING" },
      "PATCH"
    );
    const res = await PATCH(req);
    expect(res.status).toBe(401);
    const body = await jsonOf(res);
    expect(body.code).toBe("unauthorized");
  });
});

describe("authentication protection: admin endpoints", () => {
  it("GET /api/users → 401 without auth", async () => {
    const { GET } = await import("@/app/api/users/route");
    const res = await GET(createRequest("/api/users"));
    expect(res.status).toBe(401);
  });

  it("POST /api/users → 401 without auth", async () => {
    const { POST } = await import("@/app/api/users/route");
    const req = createJsonRequest("/api/users", { firstName: "Test" });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("PUT /api/users → 401 without auth", async () => {
    const { PUT } = await import("@/app/api/users/[id]/route");
    const req = createJsonRequest("/api/users/1", { firstName: "Test" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "1" }) });
    expect(res.status).toBe(401);
  });

  it("DELETE /api/users → 401 without auth", async () => {
    const { DELETE } = await import("@/app/api/users/[id]/route");
    const req = createRequest("/api/users/1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "1" }) });
    expect(res.status).toBe(401);
  });

  it("GET /api/teams → 401 without auth", async () => {
    const { GET } = await import("@/app/api/teams/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("POST /api/teams → 401 without auth", async () => {
    const { POST } = await import("@/app/api/teams/route");
    const req = createJsonRequest("/api/teams", { name: "Test" });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("DELETE /api/teams → 401 without auth", async () => {
    const { DELETE } = await import("@/app/api/teams/[id]/route");
    const req = createRequest("/api/teams/1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "1" }) });
    expect(res.status).toBe(401);
  });

  it("GET /api/statistics → 401 without auth", async () => {
    const { GET } = await import("@/app/api/statistics/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });
});
