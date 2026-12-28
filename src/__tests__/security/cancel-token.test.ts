/**
 * Security tests: cancelToken generation and self-service unsubscribe
 *
 * Checks that:
 * - cancelToken is generated correctly (64-char hex)
 * - cancelToken does not appear in the API response
 * - the unsubscribe link (GET) deletes nothing but leads to the confirmation page
 * - only the confirmation (POST) deletes the signup
 * - unsubscribing creates an EmailLog entry of type UNSUBSCRIBE
 * - invalid/missing tokens lead to an error
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { field } from "../fields";

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "delete", "count"),
  signup: mockModel("signup", "findUnique", "findMany", "create", "update", "delete", "count"),
  emailLog: mockModel("emailLog", "create", "findMany"),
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

const VALID_ACTION = {
  id: "action-1",
  title: "Infotisch Mitte",
  date: new Date("2099-04-01"),
  startTime: "10:00",
  endTime: "14:00",
  address: "Alexanderplatz 1, Berlin",
  contactName: "Lara Test",
  contactEmail: "lara@test.de",
  contactPhone: "030123456",
  category: "OTHER",
  status: "ACTIVE",
  maxParticipants: null,
  _count: { signups: 0 },
} satisfies MockRow<"action">;

const VALID_SIGNUP_BODY = {
  actionIds: ["action-1"],
  firstName: "Max",
  lastName: "Muster",
  email: "max@test.de",
  phone: "01711234567",
  privacy: true,
};

function createSignupRequest() {
  return new NextRequest("http://localhost:3000/api/signups", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "10.0.0.1",
    },
    body: JSON.stringify(VALID_SIGNUP_BODY),
  });
}

describe("cancelToken generation (POST /api/signups)", () => {
  it("creates a signup with a 64-char hex cancelToken", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.action.findUnique.mockResolvedValue(VALID_ACTION);
    mockPrisma.signup.create.mockResolvedValue({ id: "signup-1" });

    const req = createSignupRequest();
    await POST(req);

    expect(mockPrisma.signup.create).toHaveBeenCalledOnce();
    const callArgs = mockPrisma.signup.create.mock.calls[0][0];
    expect(callArgs.data.cancelToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it("cancelToken does not appear in the response body", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.action.findUnique.mockResolvedValue(VALID_ACTION);
    mockPrisma.signup.create.mockResolvedValue({ id: "signup-1" });

    const req = createSignupRequest();
    const res = await POST(req);
    const body = await jsonOf(res);
    const bodyStr = JSON.stringify(body);

    expect(bodyStr).not.toContain(field<MockRow<"signup">>("cancelToken"));
    // Also check token value doesn't appear (it's random, but verify the key is absent)
    expect(body).not.toHaveProperty(field<MockRow<"signup">>("cancelToken"));
  });
});

// ─── Self-service unsubscribe ───────────────────────────────────────────────

function createUnsubscribePost(body: unknown, path = "/api/signups/unsubscribe") {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("self-service unsubscribe: the link from the email changes nothing", () => {
  // Mail scanners (e.g. Outlook Safe Links) open every link in an email.
  // The link therefore leads to the confirmation page; only its button unsubscribes.
  it("the link in the confirmation email points to the page, not to the API", async () => {
    // The file mocks the templates for the handler tests; here the real one counts
    const { signupConfirmationEmail } =
      await vi.importActual<typeof import("@/lib/email-templates")>("@/lib/email-templates");
    const { html } = signupConfirmationEmail(
      "de", BERLIN_MITTE, "Erika",
      null,
      [
        {
          title: "Infostand",
          date: new Date("2099-01-01"),
          startTime: "10:00",
          endTime: "12:00",
          address: "Markt 1",
          contactName: "Anna",
          contactEmail: "anna@example.org",
          contactPhone: "0170 1234567",
        },
      ],
      ["abc123valid"]
    );

    expect(html).toMatch(/href="[^"]*\/unsubscribe\?token=abc123valid"/);
    expect(html).not.toContain("/api/signups/unsubscribe");
  });

  it("the unsubscribe API does not accept GET requests", async () => {
    const route = await import("@/app/api/signups/unsubscribe/route");
    expect(route).not.toHaveProperty("GET");
  });
});

describe("self-service unsubscribe: confirmation by button (POST)", () => {
  const MOCK_SIGNUP = {
    id: "signup-1",
    actionId: "action-1",
    firstName: "Max",
    lastName: "Muster",
    email: "max@test.de",
  } satisfies MockRow<"signup">;

  it("valid token: deletes the signup and creates EmailLog UNSUBSCRIBE", async () => {
    const { POST } = await import("@/app/api/signups/unsubscribe/route");

    mockPrisma.signup.findUnique.mockResolvedValue(MOCK_SIGNUP);
    mockPrisma.signup.delete.mockResolvedValue(MOCK_SIGNUP);
    mockPrisma.emailLog.create.mockResolvedValue({ id: "log-1" });

    const res = await POST(createUnsubscribePost({ token: "abc123valid" }));

    expect(res.status).toBe(200);
    expect(mockPrisma.signup.delete).toHaveBeenCalledWith({ where: { cancelToken: "abc123valid" } });
    const logArgs = mockPrisma.emailLog.create.mock.calls[0][0];
    expect(logArgs.data.type).toBe("UNSUBSCRIBE");
    expect(logArgs.data.recipientEmail).toBe("max@test.de");
    expect(logArgs.data.actionId).toBe("action-1");
    expect(logArgs.data.status).toBe("UNSUBSCRIBED: Max Muster");
  });

  it("invalid token → 404, nothing deleted", async () => {
    const { POST } = await import("@/app/api/signups/unsubscribe/route");

    mockPrisma.signup.findUnique.mockResolvedValue(null);

    const res = await POST(createUnsubscribePost({ token: "invalid-token-xyz" }));

    expect(res.status).toBe(404);
    expect(mockPrisma.signup.delete).not.toHaveBeenCalled();
  });

  it("missing token → 400", async () => {
    const { POST } = await import("@/app/api/signups/unsubscribe/route");
    const res = await POST(createUnsubscribePost({}));
    expect(res.status).toBe(400);
  });
});

describe("self-service unsubscribe: action info for the confirmation page", () => {
  it("returns only title, date and start time – no personal data", async () => {
    const { POST } = await import("@/app/api/signups/lookup/route");

    mockPrisma.signup.findUnique.mockResolvedValue({
      action: { title: "Infotisch", date: new Date("2099-04-01T00:00:00.000Z"), startTime: "10:00" },
    });

    const res = await POST(createUnsubscribePost({ token: "abc" }, "/api/signups/lookup"));
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ title: "Infotisch", date: "2099-04-01T00:00:00.000Z", startTime: "10:00" });

    const args = mockPrisma.signup.findUnique.mock.calls[0][0];
    expect(args.select).toEqual({ action: { select: { title: true, date: true, startTime: true } } });
    expect(mockPrisma.signup.delete).not.toHaveBeenCalled();
  });

  it("invalid token → 404", async () => {
    const { POST } = await import("@/app/api/signups/lookup/route");
    mockPrisma.signup.findUnique.mockResolvedValue(null);

    const res = await POST(createUnsubscribePost({ token: "x" }, "/api/signups/lookup"));
    expect(res.status).toBe(404);
  });
});
