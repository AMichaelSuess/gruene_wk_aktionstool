/**
 * Security tests: log of attack traces
 *
 * Failed logins, lockouts, denied access and server errors leave a log
 * line, without email addresses in plain text and without the arguments
 * of failed database calls.
 */
import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from "vitest";
import { mockAuth, EXPERT_TEAM_A, EXPERT_TEAM_B, createJsonRequest, createRequest } from "./helpers";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { CONSENTED, fakeCookies, fakeLoginTokens, loginRequest, newToken } from "./login-fakes";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const tokens = fakeLoginTokens();
const mockPrisma = {
  loginToken: tokens.model,
  user: mockModel("user", "findUnique", "updateMany"),
  action: mockModel("action", "findUnique", "update"),
  team: mockModel("team", "count"),
  district: mockModel("district", "count"),
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
const browser = fakeCookies();
vi.mock("next/headers", () => ({ cookies: () => browser.cookies() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn(async () => null) }));

const compare = vi.fn<(password: string, hash: string) => Promise<boolean>>();
vi.mock("bcryptjs", () => ({ default: { compare: (password: string, hash: string) => compare(password, hash) } }));

let infoSpy: MockInstance<typeof console.info>;
let errorSpy: MockInstance<typeof console.error>;

function lines(spy: MockInstance<typeof console.info>): Record<string, unknown>[] {
  return spy.mock.calls
    .map((c: unknown[]) => String(c[0]))
    .filter((l: string) => l.startsWith("{"))
    .map((l: string) => JSON.parse(l) as Record<string, unknown>);
}

const VICTIM = {
  id: "user-1",
  email: "victim@example.org",
  firstName: "Victim",
  role: "EXPERT",
  active: true,
  password: "$2b$12$hash",
  sessionVersion: 0,
  teams: [],
  ...CONSENTED,
} satisfies MockRow<"user">;

async function login(password: string, ip: string) {
  const { authorizeCredentials } = await import("@/lib/credentials");
  return authorizeCredentials({ token: await newToken(VICTIM.email), password }, loginRequest(ip));
}

beforeEach(() => {
  mockPrisma.district.count.mockResolvedValue(1);
  vi.resetModules();
  vi.clearAllMocks();
  process.env.NEXTAUTH_SECRET = "test-secret-with-at-least-32-characters!!";
  infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  tokens.reset();
  mockPrisma.user.findUnique.mockResolvedValue(VICTIM);
  mockPrisma.user.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.$transaction.mockImplementation((run: (tx: typeof mockPrisma) => unknown) => run(mockPrisma));
  compare.mockResolvedValue(false);
});

afterEach(() => {
  infoSpy.mockRestore();
  errorSpy.mockRestore();
});

describe("login log", () => {
  it("wrong password → line with IP and pseudonym, without address or password", async () => {
    await login("wrong-password", "10.1.0.1");

    const [line] = lines(infoSpy).filter((l) => l.event === "LOGIN_FAILED");
    expect(line).toMatchObject({ audit: true, actorId: null, ip: "10.1.0.1", method: "link", reason: "password" });
    expect(line.emailHash).toMatch(/^[0-9a-f]{16}$/);
    expect(JSON.stringify(line).toLowerCase()).not.toMatch(/victim|wrong-password/);
  });

  it("login without a link or trusted browser → line with the reason, without address", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    await authorizeCredentials({ email: "Victim@Example.org", password: "x" }, loginRequest("10.1.0.2"));

    const [line] = lines(infoSpy).filter((l) => l.event === "LOGIN_FAILED");
    expect(line).toMatchObject({ actorId: null, ip: "10.1.0.2", method: "trustedBrowser", reason: "noProof" });
    expect(line.emailHash).toMatch(/^[0-9a-f]{16}$/);
    expect(JSON.stringify(line).toLowerCase()).not.toContain("victim");
  });

  it("successful login → line with the account and how", async () => {
    compare.mockResolvedValue(true);
    await login("correct", "10.1.0.3");
    expect(lines(infoSpy)).toContainEqual(
      expect.objectContaining({ event: "LOGIN_SUCCEEDED", actorId: "user-1", ip: "10.1.0.3", method: "link", trustBrowser: false })
    );
  });

  it("consent given with the login → line with the version of the text, once", async () => {
    compare.mockResolvedValue(true);
    mockPrisma.user.findUnique.mockResolvedValue({ ...VICTIM, consentAt: null, consentVersion: null });
    const { authorizeCredentials } = await import("@/lib/credentials");
    const credentials = { token: await newToken(VICTIM.email), password: "correct" };

    await authorizeCredentials(credentials, loginRequest("10.1.0.4"));
    expect(lines(infoSpy)).toContainEqual(expect.objectContaining({ event: "LOGIN_FAILED", method: "link", reason: "noConsent" }));
    expect(lines(infoSpy).filter((l) => l.event === "CONSENT_GIVEN")).toEqual([]);

    await authorizeCredentials({ ...credentials, consent: "2026-12" }, loginRequest("10.1.0.4"));
    const [line, ...more] = lines(infoSpy).filter((l) => l.event === "CONSENT_GIVEN");
    expect(line).toMatchObject({ actorId: "user-1", version: "2026-12" });
    expect(more).toEqual([]);
    expect(JSON.stringify(line).toLowerCase()).not.toContain("victim");
  });

  it("same address in a different spelling → same pseudonym", async () => {
    const { emailPseudonym } = await import("@/lib/audit");
    expect(emailPseudonym(" Victim@Example.org ")).toBe(emailPseudonym("victim@example.org"));
    expect(emailPseudonym("a@example.org")).not.toBe(emailPseudonym("b@example.org"));
  });

  it("the 5th failed attempt reports the lockout once; attempts during it leave one line a minute", async () => {
    for (let i = 0; i < 9; i++) await login("wrong", "10.2.0.1");

    const all = lines(infoSpy);
    expect(all.filter((l) => l.event === "LOGIN_FAILED" && l.reason === "password")).toHaveLength(5);
    expect(all.filter((l) => l.event === "LOGIN_FAILED" && l.reason === "locked")).toHaveLength(1);
    const lockouts = all.filter((l) => l.event === "LOGIN_LOCKED");
    expect(lockouts).toHaveLength(1);
    expect(lockouts[0].locked).toEqual(["email+ip"]);
  });
});

describe("denied access", () => {
  it("expert of a foreign team reads signups → 403 and log line", async () => {
    await mockAuth(EXPERT_TEAM_B);
    mockPrisma.action.findUnique.mockResolvedValue({ createdById: "someone", teams: [{ teamId: "team-a" }] });
    const { GET } = await import("@/app/api/actions/[id]/signups/route");

    const res = await GET(createRequest("/api/actions/act-1/signups"), {
      params: Promise.resolve({ id: "act-1" }),
    });

    expect(res.status).toBe(403);
    const [line] = lines(infoSpy).filter((l) => l.event === "ACCESS_DENIED");
    expect(line).toMatchObject({ actorId: EXPERT_TEAM_B.user.id, actionId: "act-1" });
  });
});

describe("server errors", () => {
  it("logs type, code and first line, not the arguments of the call", async () => {
    const { logServerError } = await import("@/lib/audit");
    const err = Object.assign(
      new Error("\nInvalid `prisma.signup.create()` invocation:\n\n{ data: { email: \"secret@example.org\" } }"),
      { name: "PrismaClientKnownRequestError", code: "P2002" }
    );
    logServerError("POST /api/signups", err);

    const [line] = lines(errorSpy);
    expect(line).toMatchObject({
      serverError: true,
      route: "POST /api/signups",
      name: "PrismaClientKnownRequestError",
      code: "P2002",
      message: "Invalid `prisma.signup.create()` invocation:",
    });
    expect(JSON.stringify(line)).not.toContain("secret@example.org");
  });
});

describe("contact email address", () => {
  const EXISTING = {
    id: "action-1",
    title: "Infostand",
    date: new Date("2099-06-01"),
    startTime: "10:00",
    endTime: "12:00",
    address: "Alexanderplatz 1",
    districtId: "district-1",
    category: "INFO_STAND",
    contactName: "Lara",
    contactEmail: "lara@example.org",
    contactPhone: "030123456",
    maxParticipants: null,
    status: "ACTIVE",
    createdById: EXPERT_TEAM_A.user.id,
    teams: [{ teamId: "team-a" }],
    signups: [],
  } satisfies MockRow<"action">;

  function body(contactEmail: string) {
    return {
      title: EXISTING.title,
      date: "2099-06-01",
      startTime: "10:00",
      endTime: "12:00",
      address: EXISTING.address,
      districtId: "district-1",
      category: "INFO_STAND",
      contactName: "Lara",
      contactEmail,
      contactPhone: "030123456",
    };
  }

  async function put(contactEmail: string) {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(EXISTING);
    mockPrisma.action.update.mockResolvedValue({ ...EXISTING, contactEmail: contactEmail });
    const { PUT } = await import("@/app/api/actions/[id]/route");
    return PUT(createJsonRequest("/api/actions/action-1", body(contactEmail), "PUT"), {
      params: Promise.resolve({ id: "action-1" }),
    });
  }

  it("a change is logged, without the address", async () => {
    const res = await put("new@example.org");
    expect(res.status).toBe(200);
    const rows = lines(infoSpy).filter((l) => l.event === "CONTACT_CHANGED");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorId: EXPERT_TEAM_A.user.id, actionId: "action-1" });
    expect(JSON.stringify(rows[0])).not.toContain("example.org");
  });

  it("same address → no log line", async () => {
    const res = await put("lara@example.org");
    expect(res.status).toBe(200);
    expect(lines(infoSpy).filter((l) => l.event === "CONTACT_CHANGED")).toHaveLength(0);
  });
});

