/**
 * Security tests: staff log in with two steps, email link and password
 *
 * Neither step alone creates a session, whatever is sent to the NextAuth
 * callback. The role in the database decides, not the token.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { fakePeople, type Person } from "../people";
import type { MockClient } from "../prisma-mock";
import { CONSENTED, fakeCookies, fakeLoginTokens, loginRequest, newToken } from "./login-fakes";

const tokens = fakeLoginTokens();
const people = fakePeople();
const mockPrisma = people.withModels({ loginToken: tokens.model }) satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const browser = fakeCookies();
vi.mock("next/headers", () => ({ cookies: () => browser.cookies() }));

const compare = vi.fn<(password: string, hash: string) => Promise<boolean>>();
vi.mock("bcryptjs", () => ({ default: { compare: (password: string, hash: string) => compare(password, hash) } }));

const EXPERT = {
  id: "u1",
  email: "expert@example.org",
  firstName: "Erika",
  lastName: "Expert",
  role: "EXPERT",
  active: true,
  password: "$2b$12$realhash",
  sessionVersion: 4,
  mustChangePassword: false,
  teamIds: ["t1"],
  ...CONSENTED,
} satisfies Person;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret-with-at-least-32-characters!!");
  tokens.reset();
  browser.jar.clear();
  people.reset([EXPERT]);
  compare.mockImplementation(async (password) => password === "correct");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function login(credentials: Record<string, unknown>, ip?: string) {
  const { authorizeCredentials } = await import("@/lib/credentials");
  return authorizeCredentials(credentials, loginRequest(ip));
}

describe("one step alone is not enough", () => {
  it("link and password → person with role, teams and session version", async () => {
    const token = await newToken(EXPERT.email);
    expect(await login({ token, password: "correct" })).toEqual({
      id: "u1",
      chapterId: FIRST_CHAPTER_ID,
      email: EXPERT.email,
      name: "Erika Expert",
      role: "EXPERT",
      platformAdmin: false,
      teamIds: ["t1"],
      sessionVersion: 4,
      mustChangePassword: false,
      locale: null,
    });
  });

  it.each(["EXPERT", "ADMIN"] as const)("%s: address and password without the link → no login", async (role) => {
    people.set([{ ...EXPERT, role }]);
    expect(await login({ email: EXPERT.email, password: "correct" })).toBeNull();
    // Refused before the password is checked: guessing is pointless
    expect(compare).not.toHaveBeenCalled();
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it.each(["EXPERT", "ADMIN"] as const)("%s: link without or with a wrong password → no login", async (role) => {
    people.set([{ ...EXPERT, role }]);
    const token = await newToken(EXPERT.email);
    expect(await login({ token })).toBeNull();
    expect(await login({ token, password: "" })).toBeNull();
    expect(await login({ token, email: EXPERT.email })).toBeNull();
    expect(await login({ token, password: "wrong" })).toBeNull();
  });

  it("a made-up token with the right address and password → no login", async () => {
    expect(await login({ token: "f".repeat(64), email: EXPERT.email, password: "correct" })).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("the token decides whose account it is, not the address sent along", async () => {
    people.set([EXPERT, { ...EXPERT, id: "u2", email: "admin@example.org", role: "ADMIN" }]);
    const token = await newToken(EXPERT.email);
    expect((await login({ token, email: "admin@example.org", password: "correct" }))?.id).toBe("u1");
  });
});

describe("the account in the database decides", () => {
  it("inactive account → no login", async () => {
    const token = await newToken(EXPERT.email);
    people.set([{ ...EXPERT, active: false }]);
    expect(await login({ token, password: "correct" })).toBeNull();
  });

  it("address changed since the link was sent → no login", async () => {
    const token = await newToken(EXPERT.email);
    people.set([{ ...EXPERT, email: "new@example.org" }]);
    expect(await login({ token, password: "correct" })).toBeNull();
  });

  it("a role the app doesn't know → no login", async () => {
    const token = await newToken(EXPERT.email);
    people.set([{ ...EXPERT, role: "UNKNOWN" as string as Role }]);
    expect(await login({ token, password: "correct" })).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("role changed since the link was sent → the new role", async () => {
    people.set([{ ...EXPERT, role: "ADMIN" }]);
    const token = await newToken(EXPERT.email);
    people.set([EXPERT]);
    expect((await login({ token, password: "correct" }))?.role).toBe("EXPERT");
  });
});

describe("token", () => {
  it("the database holds only the hash, valid for 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const token = await newToken(EXPERT.email);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    const [row] = tokens.rows();
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.expiresAt.getTime() - Date.now()).toBe(15 * 60 * 1000);
  });

  it("works once", async () => {
    const token = await newToken(EXPERT.email);
    expect(await login({ token, password: "correct" })).not.toBeNull();
    expect(await login({ token, password: "correct" })).toBeNull();
  });

  it("two logins at the same moment → only one succeeds", async () => {
    const token = await newToken(EXPERT.email);
    const results = await Promise.all([
      login({ token, password: "correct" }),
      login({ token, password: "correct" }),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("expires after 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const token = await newToken(EXPERT.email);
    vi.advanceTimersByTime(15 * 60 * 1000);
    expect(await login({ token, password: "correct" })).toBeNull();
  });

  it("still works after a mistyped password", async () => {
    const token = await newToken(EXPERT.email);
    expect(await login({ token, password: "wrong" })).toBeNull();
    expect(await login({ token, password: "correct" })).not.toBeNull();
  });

  // From different IPs, so that the token's own limit is tested
  it("is invalid after 5 wrong passwords", async () => {
    const token = await newToken(EXPERT.email);
    for (let i = 0; i < 5; i++) await login({ token, password: "wrong" }, `10.0.1.${i}`);
    expect(await login({ token, password: "correct" }, "10.0.1.9")).toBeNull();
    expect(compare).toHaveBeenCalledTimes(5);
  });

  it("parallel requests can't try more than 5 passwords", async () => {
    const token = await newToken(EXPERT.email);
    await Promise.all(Array.from({ length: 30 }, (_, i) => login({ token, password: "wrong" }, `10.0.2.${i}`)));
    expect(compare).toHaveBeenCalledTimes(5);
  });
});
