/**
 * Security tests: input validation
 *
 * Checks that invalid, malicious or tampered input is rejected
 * correctly (protection against injection attacks).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createJsonRequest, ADMIN_SESSION } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "updateMany", "delete", "count"),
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
  vi.resetModules();
});

function createSignupBody(overrides: Record<string, unknown> = {}) {
  return {
    actionIds: ["action-1"],
    firstName: "Max",
    lastName: "Muster",
    email: "max@test.de",
    phone: "01711234567",
    privacy: true,
    ...overrides,
  };
}

describe("input validation: public signup", () => {
  it("invalid email address → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: JSON.stringify(createSignupBody({ email: "not-an-email" })),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("missing required fields → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
      body: JSON.stringify({ actionIds: ["action-1"] }), // Only actionIds, the rest is missing
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("empty actionIds → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.3" },
      body: JSON.stringify(createSignupBody({ actionIds: [] })),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("SQL injection attempt in the name → caught by Zod/Prisma", async () => {
    const { POST } = await import("@/app/api/signups/route");

    // Action exists
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      status: "ACTIVE",
      maxParticipants: null,
      _count: { signups: 0 },
    });
    mockPrisma.signup.create.mockResolvedValue({ id: "signup-1" });

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.4" },
      body: JSON.stringify(createSignupBody({
        firstName: "Robert'; DROP TABLE signups;--",
        lastName: "Muster",
      })),
    });

    const res = await POST(req);

    // Prisma parameterizes all queries – SQL injection is not possible.
    // The request may go through (Zod accepts the string), but Prisma
    // treats it as a safe string parameter.
    if (res.status === 200) {
      const createCall = mockPrisma.signup.create.mock.calls[0][0];
      // The value is passed as a string parameter, NOT executed as SQL
      expect(createCall.data.firstName).toBe("Robert'; DROP TABLE signups;--");
    }
    // Alternatively: Zod could reject the value – both are acceptable
    expect([200, 400]).toContain(res.status);
  });

  it("privacy policy not accepted → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.5" },
      body: JSON.stringify(createSignupBody({ privacy: false })),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("neither phone nor Signal given → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.6" },
      body: JSON.stringify({
        actionIds: ["action-1"],
        firstName: "Max",
        lastName: "Muster",
        email: "max@test.de",
        phone: "",
        signalName: "",
        privacy: true,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

describe("input validation: PUT /api/users (userUpdateSchema)", () => {
  beforeEach(() => {
    mockPrisma.user.findUnique.mockResolvedValue({ email: "test@test.de", role: "EXPERT", active: true });
  });

  it("PUT: an ID in the body is ignored, the ID from the path counts", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/users/[id]/route");
    mockPrisma.user.update.mockResolvedValue({ id: "user-1", password: "hash", teams: [] });

    const req = createJsonRequest("/api/users/user-1", { id: "other-user", firstName: "Test" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "user-1" }) });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "user-1", role: "EXPERT" } })
    );
  });

  it("PUT with an invalid email format is rejected (400)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/users/[id]/route");

    const req = createJsonRequest("/api/users/user-1", { email: "not-an-email" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "user-1" }) });

    expect(res.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("PUT ignores a password: only the person sets it, with a link", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/users/[id]/route");

    const req = createJsonRequest("/api/users/user-1", { firstName: "Neuer", lastName: "Name", password: "a-long-password" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "user-1" }) });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update.mock.calls[0][0].data).toEqual({
      firstName: "Neuer",
      lastName: "Name",
    });
  });

  it("PUT with an invalid role is rejected (400)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/users/[id]/route");

    const req = createJsonRequest("/api/users/user-1", { role: "SUPERADMIN" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "user-1" }) });

    expect(res.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("PUT with a valid partial update works (200)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/users/[id]/route");

    mockPrisma.user.update.mockResolvedValue({
      id: "user-1",
      firstName: "Neuer",
      lastName: "Name",
      email: "test@test.de",
      role: "EXPERT",
      active: true,
      password: "hash",
      createdAt: new Date(),
      updatedAt: new Date(),
      teams: [],
    });

    const req = createJsonRequest("/api/users/user-1", { lastName: "Name" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "user-1" }) });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "user-1", role: "EXPERT" } })
    );
  });

  it("PUT with active=false works (boolean validation)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/users/[id]/route");

    mockPrisma.user.update.mockResolvedValue({
      id: "user-1",
      firstName: "Test",
      lastName: "User",
      email: "test@test.de",
      role: "EXPERT",
      active: false,
      password: "hash",
      createdAt: new Date(),
      updatedAt: new Date(),
      teams: [],
    });

    const req = createJsonRequest("/api/users/user-1", { active: false }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "user-1" }) });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledTimes(1);
    const { where, data } = mockPrisma.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: "user-1", role: "EXPERT" });
    expect(data).toMatchObject({ active: false });
  });
});

describe("input validation: PATCH /api/actions", () => {
  it("invalid category is rejected (400)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PATCH } = await import("@/app/api/actions/route");

    const req = createJsonRequest(
      "/api/actions",
      { ids: ["action-1"], category: "DROP TABLE actions" },
      "PATCH"
    );
    const res = await PATCH(req);

    expect(res.status).toBe(400);
    expect(mockPrisma.action.updateMany).not.toHaveBeenCalled();
  });

  it("empty ids array is rejected (400)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PATCH } = await import("@/app/api/actions/route");

    const req = createJsonRequest(
      "/api/actions",
      { ids: [], category: "CANVASSING" },
      "PATCH"
    );
    const res = await PATCH(req);

    expect(res.status).toBe(400);
    // Without this check updateMany would run without an id filter
    expect(mockPrisma.action.updateMany).not.toHaveBeenCalled();
  });

  it("missing category is rejected (400)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PATCH } = await import("@/app/api/actions/route");

    const req = createJsonRequest(
      "/api/actions",
      { ids: ["action-1"] },
      "PATCH"
    );
    const res = await PATCH(req);

    expect(res.status).toBe(400);
    expect(mockPrisma.action.updateMany).not.toHaveBeenCalled();
  });

  it("valid input is accepted (200)", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PATCH } = await import("@/app/api/actions/route");
    mockPrisma.action.updateMany.mockResolvedValue({ count: 1 });

    const req = createJsonRequest(
      "/api/actions",
      { ids: ["action-1"], category: "INFO_STAND" },
      "PATCH"
    );
    const res = await PATCH(req);

    expect(res.status).toBe(200);
    const body = await jsonOf(res);
    expect(body.count).toBe(1);
  });
});

describe("input validation: limits of the public signup", () => {
  function post(body: unknown, ip: string, headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  }

  it("101 actions at once → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const ids = Array.from({ length: 101 }, (_, i) => `action-${i}`);
    const res = await POST(post(createSignupBody({ actionIds: ids }), "10.1.0.1"));
    expect(res.status).toBe(400);
  });

  it("first name with 101 characters → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const res = await POST(post(createSignupBody({ firstName: "a".repeat(101) }), "10.1.0.2"));
    expect(res.status).toBe(400);
  });

  it("request over 32 KB → 413, without database access", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const body = JSON.stringify(createSignupBody({ lastName: "x".repeat(40_000) }));
    const res = await POST(post(body, "10.1.0.3"));
    expect(res.status).toBe(413);
    expect(mockPrisma.action.findUnique).not.toHaveBeenCalled();
  });

  it("Content-Length over the limit → 413 before reading", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const res = await POST(post(createSignupBody(), "10.1.0.4", { "content-length": "999999" }));
    expect(res.status).toBe(413);
  });

  it("invalid JSON → 400", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const res = await POST(post("{kaputt", "10.1.0.5"));
    expect(res.status).toBe(400);
  });

  it("duplicate action IDs → only one signup", async () => {
    const { POST } = await import("@/app/api/signups/route");
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      title: "T",
      date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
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
    mockPrisma.signup.create.mockResolvedValue({});

    const res = await POST(
      post(createSignupBody({ actionIds: ["action-1", "action-1", "action-1"] }), "10.1.0.6")
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.signup.create).toHaveBeenCalledTimes(1);
  });
});

describe("password rules for managed accounts", () => {
  it("fewer than 12 characters, more than 72 bytes → rejected; 12 characters → ok", async () => {
    const { passwordLinkSchema, passwordChangeSchema } = await import("@/lib/validators");
    const accepts = (newPassword: string) => {
      const results = [
        passwordLinkSchema.safeParse({ token: "t", newPassword }).success,
        passwordChangeSchema.safeParse({ currentPassword: "current", newPassword }).success,
      ];
      expect(results[0]).toBe(results[1]);
      return results[0];
    };

    expect(accepts("a".repeat(11))).toBe(false);
    expect(accepts("a".repeat(12))).toBe(true);
    expect(accepts("a".repeat(73))).toBe(false);
    // 37 umlauts = 74 bytes: bcrypt would ignore the rest
    expect(accepts("ä".repeat(37))).toBe(false);
  });
});
