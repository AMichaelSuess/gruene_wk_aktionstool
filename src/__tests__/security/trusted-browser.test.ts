/**
 * Security tests: trusted browser
 *
 * For 30 days, the signed cookie replaces the link in the email, never the
 * password. It belongs to one account and ends with a new session version
 * (changed password or email address).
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
vi.mock("bcryptjs", () => ({ default: { compare: async (password: string) => password === "correct" } }));

const EXPERT = {
  id: "u1",
  email: "expert@example.org",
  firstName: "Expert",
  role: "EXPERT",
  active: true,
  password: "$2b$12$realhash",
  sessionVersion: 4,
  mustChangePassword: false,
  teams: [],
  ...CONSENTED,
} satisfies MockRow<"user">;
const ADMIN = { ...EXPERT, id: "u2", email: "admin@example.org", role: "ADMIN" } satisfies MockRow<"user">;

const COOKIE = "trusted-browser";
const DAY = 24 * 60 * 60 * 1000;
let users: MockRow<"user">[];

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret-with-at-least-32-characters!!");
  vi.stubEnv("AUTH_SECRET", "");
  vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
  tokens.reset();
  browser.jar.clear();
  users = [EXPERT, ADMIN];
  mockPrisma.user.findUnique.mockImplementation(
    async ({ where }) => users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ?? null
  );
  mockPrisma.user.updateMany.mockImplementation((args) => updateUsers(users)(args));
  mockPrisma.$transaction.mockImplementation((run: (tx: typeof mockPrisma) => unknown) => run(mockPrisma));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function login(credentials: Record<string, unknown>) {
  const { authorizeCredentials } = await import("@/lib/credentials");
  return authorizeCredentials(credentials, loginRequest());
}

async function trust(user: { email: string } = EXPERT) {
  await login({ token: await newToken(user.email), password: "correct", trustBrowser: "true" });
}

async function firstStep(email: string) {
  const { POST } = await import("@/app/api/login-links/route");
  return (await jsonOf(await POST(createJsonRequest("/api/login-links", { email })))).step;
}

describe("trusting a browser", () => {
  it("only with the box ticked and after a successful login", async () => {
    await login({ token: await newToken(EXPERT.email), password: "correct" });
    await login({ token: await newToken(EXPERT.email), password: "correct", trustBrowser: "false" });
    await login({ token: await newToken(EXPERT.email), password: "wrong", trustBrowser: "true" });
    await login({ email: EXPERT.email, password: "correct", trustBrowser: "true" });
    expect(browser.set).not.toHaveBeenCalled();

    await trust();
    expect(browser.set).toHaveBeenCalledTimes(1);
    expect(browser.set.mock.calls[0][0]).toBe(COOKIE);
    expect(browser.set.mock.calls[0][2]).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
  });

  it("on https the cookie is Secure and bound to the host", async () => {
    vi.stubEnv("NEXTAUTH_URL", "https://actions.example.org");
    await trust();
    expect(browser.set.mock.calls[0][0]).toBe("__Host-trusted-browser");
    expect(browser.set.mock.calls[0][2]).toMatchObject({ secure: true, httpOnly: true, path: "/" });
  });
});

describe("login in a trusted browser", () => {
  it("skips the email, but still needs the password", async () => {
    await trust();
    expect(await firstStep(" Expert@Example.org ")).toBe("password");
    expect(await login({ email: EXPERT.email })).toBeNull();
    expect(await login({ email: EXPERT.email, password: "wrong" })).toBeNull();
    expect((await login({ email: "Expert@Example.org", password: "correct" }))?.id).toBe("u1");
  });

  async function expectRefused(email = EXPERT.email) {
    expect(await firstStep(email)).toBe("checkEmail");
    expect(await login({ email, password: "correct" })).toBeNull();
  }

  it("not for another account", async () => {
    await trust();
    await expectRefused(ADMIN.email);
  });

  it("not with a forged or changed cookie", async () => {
    await trust();
    const value = browser.jar.get(COOKIE)!;
    const [, version, expiresAt, signature] = value.split(".");
    for (const forged of [
      `u2.${version}.${expiresAt}.${signature}`,
      `u1.5.${expiresAt}.${signature}`,
      `u1.${version}.${Number(expiresAt) + DAY}.${signature}`,
      `u1.${version}.${expiresAt}.`,
      `u1.${version}.${expiresAt}`,
      `u1.${version}.${expiresAt}.${"A".repeat(43)}`,
      "nonsense",
    ]) {
      browser.jar.set(COOKIE, forged);
      await expectRefused(forged.startsWith("u2") ? ADMIN.email : EXPERT.email);
    }
  });

  it("not when signed with another secret", async () => {
    await trust();
    vi.stubEnv("NEXTAUTH_SECRET", "another-secret-with-32-characters-or-more");
    await expectRefused();
  });

  it("not after 30 days", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await trust();
    vi.advanceTimersByTime(30 * DAY - 1000);
    expect(await firstStep(EXPERT.email)).toBe("password");
    vi.advanceTimersByTime(1000);
    await expectRefused();
  });

  it("not after the password or email address changed (new session version)", async () => {
    await trust();
    users = [{ ...EXPERT, sessionVersion: 5 }];
    await expectRefused();
  });

  it("not for an inactive account or a role the app doesn't know", async () => {
    await trust();
    users = [{ ...EXPERT, active: false }];
    await expectRefused();
    users = [{ ...EXPERT, role: "UNKNOWN" as string as Role }];
    await expectRefused();
  });
});
