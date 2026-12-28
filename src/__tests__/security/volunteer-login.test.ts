/**
 * Security tests: login of volunteers, and consent of everyone
 *
 * Volunteers have no password: the email link alone logs them in. It must never
 * do that for an expert or admin, whatever the account was when the link was
 * sent. Nobody logs in without having agreed to having an account.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { createJsonRequest } from "./helpers";
import { jsonOf } from "../response";
import { CONSENTED, fakeCookies, fakeLoginTokens, loginRequest, newToken, updateUsers } from "./login-fakes";

const tokens = fakeLoginTokens();
const mockPrisma = {
  user: mockModel("user", "findUnique", "updateMany"),
  loginToken: tokens.model,
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => true) }));

const browser = fakeCookies();
vi.mock("next/headers", () => ({ cookies: () => browser.cookies() }));

// Like bcrypt, throws when there is nothing to compare with
const compare = vi.fn<(password: string, hash: string) => Promise<boolean>>();
vi.mock("bcryptjs", () => ({ default: { compare: (password: string, hash: string) => compare(password, hash) } }));

const VOLUNTEER = {
  id: "v1",
  email: "volunteer@example.org",
  firstName: "Vera",
  lastName: "Volunteer",
  role: "VOLUNTEER",
  active: true,
  password: null,
  sessionVersion: 2,
  mustChangePassword: false,
  teams: [],
  ...CONSENTED,
} satisfies MockRow<"user">;
const EXPERT = { ...VOLUNTEER, id: "u1", email: "expert@example.org", role: "EXPERT", password: "$2b$12$hash" } satisfies MockRow<"user">;
const NOT_ASKED = { consentAt: null, consentVersion: null } satisfies MockRow<"user">;
const CONSENT = "2026-12";

let users: MockRow<"user">[];

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret-with-at-least-32-characters!!");
  vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
  vi.spyOn(console, "info").mockImplementation(() => {});
  tokens.reset();
  browser.jar.clear();
  users = [VOLUNTEER, EXPERT];
  mockPrisma.user.findUnique.mockImplementation(
    async ({ where }) => users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ?? null
  );
  mockPrisma.user.updateMany.mockImplementation((args) => updateUsers(users)(args));
  mockPrisma.$transaction.mockImplementation((run: (tx: typeof mockPrisma) => unknown) => run(mockPrisma));
  compare.mockImplementation(async (password, hash) => {
    if (typeof hash !== "string") throw new Error("Illegal arguments");
    return password === "correct";
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function login(credentials: Record<string, unknown>) {
  const { authorizeCredentials } = await import("@/lib/credentials");
  return authorizeCredentials(credentials, loginRequest());
}

const account = (email: string) => users.find((u) => u.email === email)!;

describe("a volunteer", () => {
  it("logs in with the link alone, once", async () => {
    const token = await newToken(VOLUNTEER.email);
    expect(await login({ token })).toEqual({
      id: "v1",
      email: VOLUNTEER.email,
      name: "Vera Volunteer",
      role: "VOLUNTEER",
      teamIds: [],
      sessionVersion: 2,
      mustChangePassword: false,
      locale: null,
    });
    expect(await login({ token })).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("of two logins at the same moment only one succeeds", async () => {
    const token = await newToken(VOLUNTEER.email);
    expect((await Promise.all([login({ token }), login({ token })])).filter(Boolean)).toHaveLength(1);
  });

  it("not with an expired link, an inactive account or without a link", async () => {
    expect(await login({ email: VOLUNTEER.email, password: "correct" })).toBeNull();
    vi.useFakeTimers({ toFake: ["Date"] });
    const expired = await newToken(VOLUNTEER.email);
    vi.advanceTimersByTime(15 * 60 * 1000);
    expect(await login({ token: expired })).toBeNull();

    const token = await newToken(VOLUNTEER.email);
    users = [{ ...VOLUNTEER, active: false }];
    expect(await login({ token })).toBeNull();
  });

  it("never gets a trusted browser, even when the request asks for it", async () => {
    expect(await login({ token: await newToken(VOLUNTEER.email), trustBrowser: "true" })).not.toBeNull();
    expect(browser.set).not.toHaveBeenCalled();
  });

  it("a trusted browser from the time as expert neither logs in nor skips the email", async () => {
    const token = await newToken(EXPERT.email);
    expect(await login({ token, password: "correct", trustBrowser: "true" })).not.toBeNull();
    expect(browser.jar.size).toBe(1);

    // Even if the session version had not gone up with the new role
    users = [{ ...EXPERT, role: "VOLUNTEER", password: null }];
    expect(await login({ email: EXPERT.email, password: "correct" })).toBeNull();
    const { POST } = await import("@/app/api/login-links/route");
    const res = await POST(createJsonRequest("/api/login-links", { email: EXPERT.email }));
    expect(await jsonOf(res)).toEqual({ step: "checkEmail" });
  });
});

describe("the link alone never opens a staff account", () => {
  it.each(["EXPERT", "ADMIN"] as const)("%s, with or without a password in the database", async (role) => {
    for (const password of ["$2b$12$hash", null]) {
      users = [{ ...EXPERT, role, password }];
      const token = await newToken(EXPERT.email);
      expect(await login({ token })).toBeNull();
      expect(await login({ token, password: "" })).toBeNull();
      expect(await login({ token, role: "VOLUNTEER", needs: "link", consent: CONSENT })).toBeNull();
    }
    expect(mockPrisma.user.updateMany).not.toHaveBeenCalled();
  });

  it("a volunteer who became an expert after the link was sent needs a password", async () => {
    const token = await newToken(VOLUNTEER.email);
    users = [{ ...VOLUNTEER, role: "EXPERT", mustChangePassword: true, sessionVersion: 3 }];
    expect(await login({ token })).toBeNull();
    // There is none yet: whatever is sent is wrong
    for (const password of ["correct", "null", "undefined", " "]) expect(await login({ token, password })).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("also when the role changes while the login is running", async () => {
    const token = await newToken(VOLUNTEER.email);
    // The login has read the volunteer; before it finishes, an admin promotes them
    mockPrisma.user.findUnique.mockImplementationOnce(async () => {
      users = [{ ...VOLUNTEER, role: "ADMIN", sessionVersion: 3 }];
      return VOLUNTEER;
    });
    expect(await login({ token })).toBeNull();
  });
});

describe("the last login", () => {
  it.each([VOLUNTEER, EXPERT])("is recorded for $role, only when it succeeds", async ({ email }) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-05T10:00:00Z") });
    await login({ token: "f".repeat(64), password: "correct" });
    expect(account(email).lastActiveAt).toBeUndefined();
    await login({ token: await newToken(email), password: "correct" });
    expect(account(email).lastActiveAt).toEqual(new Date("2027-01-05T10:00:00Z"));
  });
});

describe("consent", () => {
  const roles: [Role, Record<string, string>][] = [
    ["VOLUNTEER", {}],
    ["EXPERT", { password: "correct" }],
    ["ADMIN", { password: "correct" }],
  ];

  it.each(roles)("%s without it: no login; the link still works afterwards", async (role, proof) => {
    users = [{ ...EXPERT, role, password: role === "VOLUNTEER" ? null : EXPERT.password, ...NOT_ASKED }];
    const token = await newToken(EXPERT.email);
    for (const consent of [undefined, "", "true", "on", "2020-01"]) {
      expect(await login({ token, ...proof, consent })).toBeNull();
    }
    expect(account(EXPERT.email)).toMatchObject(NOT_ASKED);

    // Only 5 attempts with a password, so a new link
    const next = proof.password ? await newToken(EXPERT.email) : token;
    expect(await login({ token: next, ...proof, consent: CONSENT })).not.toBeNull();
    expect(account(EXPERT.email)).toMatchObject({ consentAt: expect.any(Date) as Date, consentVersion: CONSENT });
  });

  it("the version that was shown is stored, so the language is known too", async () => {
    users = [{ ...VOLUNTEER, ...NOT_ASKED }];
    expect(await login({ token: await newToken(VOLUNTEER.email), consent: "2026-12-en" })).not.toBeNull();
    expect(account(VOLUNTEER.email)).toMatchObject({ consentVersion: "2026-12-en" });
    // Someone who has agreed keeps their version, whatever a later request says
    expect(await login({ token: await newToken(VOLUNTEER.email), consent: CONSENT })).not.toBeNull();
    expect(account(VOLUNTEER.email)).toMatchObject({ consentVersion: "2026-12-en" });
  });

  it("is asked once: later logins neither need nor change it", async () => {
    expect(await login({ token: await newToken(VOLUNTEER.email), consent: CONSENT })).not.toBeNull();
    expect(account(VOLUNTEER.email)).toMatchObject(CONSENTED);
  });

  it("is also asked in a trusted browser, where nobody sends an email", async () => {
    expect(await login({ token: await newToken(EXPERT.email), password: "correct", trustBrowser: "true" })).not.toBeNull();
    users = [{ ...EXPERT, ...NOT_ASKED }];

    const { POST } = await import("@/app/api/login-links/route");
    const res = await POST(createJsonRequest("/api/login-links", { email: EXPERT.email }));
    expect(await jsonOf(res)).toEqual({ step: "password", needsConsent: true });
    expect(await login({ email: EXPERT.email, password: "correct" })).toBeNull();
    expect(await login({ email: EXPERT.email, password: "correct", consent: CONSENT })).not.toBeNull();
  });
});
