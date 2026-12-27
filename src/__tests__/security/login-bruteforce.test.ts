/**
 * Security tests: login against password guessing
 *
 * After 5 failed attempts per account and IP (or 20 per IP) within 15 minutes,
 * nothing is checked any more: even the right password doesn't help then, and
 * neither does a new login link. Every attempt here uses a new link, so the
 * limits per account and IP are tested, not the one per link
 * (login-two-steps.test.ts).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { CONSENTED, fakeCookies, fakeLoginTokens, loginRequest, newToken } from "./login-fakes";

const tokens = fakeLoginTokens();
const mockPrisma = {
  user: mockModel("user", "findUnique", "updateMany"),
  loginToken: tokens.model,
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
const browser = fakeCookies();
vi.mock("next/headers", () => ({ cookies: () => browser.cookies() }));

const compare = vi.fn<(password: string, hash: string) => Promise<boolean>>();
vi.mock("bcryptjs", () => ({ default: { compare: (password: string, hash: string) => compare(password, hash) } }));

const USER = {
  id: "u1",
  email: "expert@example.org",
  firstName: "Expert",
  role: "EXPERT",
  active: true,
  password: "$2b$12$realhash",
  teams: [{ teamId: "t1" }],
  ...CONSENTED,
} satisfies MockRow<"user">;

/** A login with a new link for the address */
async function attempt(email: string, password: string, ip: string) {
  const { authorizeCredentials } = await import("@/lib/credentials");
  return authorizeCredentials({ token: await newToken(email), password }, loginRequest(ip));
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  tokens.reset();
  mockPrisma.user.findUnique.mockImplementation(async ({ where }) => ({ ...USER, email: where.email as string }));
  mockPrisma.user.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.$transaction.mockImplementation((run: (tx: typeof mockPrisma) => unknown) => run(mockPrisma));
  compare.mockImplementation(async (pw: string, hash: string) => pw === "correct" && hash === USER.password);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("login: limiting failed attempts", () => {
  it("after 5 failed attempts for an email from one IP, nothing from there is checked any more, not even the right password", async () => {

    for (let i = 0; i < 5; i++) {
      expect(await attempt(USER.email, "wrong", "10.0.1.1")).toBeNull();
    }
    compare.mockClear();

    const result = await attempt(USER.email, "correct", "10.0.1.1");
    expect(result).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("failed attempts from a foreign IP do not lock the person out (login from their own IP works)", async () => {
    for (let i = 0; i < 5; i++) {
      await attempt(USER.email, "wrong", "10.0.2.66");
    }
    expect(await attempt(USER.email, "correct", "10.0.2.1")).not.toBeNull();
  });

  it("after 50 failed attempts for an email from many IPs, the account is locked everywhere", async () => {
    for (let i = 0; i < 50; i++) {
      await attempt(USER.email, "wrong", `10.1.${Math.floor(i / 4)}.${i % 4}`);
    }
    compare.mockClear();
    expect(await attempt(USER.email, "correct", "10.2.0.1")).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("lock expires after 15 minutes", async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 5; i++) {
      await attempt(USER.email, "wrong", "10.0.3.1");
    }
    vi.advanceTimersByTime(15 * 60 * 1000 + 1);
    expect(await attempt(USER.email, "correct", "10.0.3.1")).not.toBeNull();
  });

  it("successful login resets the counter of the email", async () => {
    for (let i = 0; i < 4; i++) {
      await attempt(USER.email, "wrong", `10.0.4.${i}`);
    }
    expect(await attempt(USER.email, "correct", "10.0.4.9")).not.toBeNull();
    for (let i = 0; i < 4; i++) {
      await attempt(USER.email, "wrong", `10.0.5.${i}`);
    }
    expect(await attempt(USER.email, "correct", "10.0.5.9")).not.toBeNull();
  });

  it("after 20 failed attempts from one IP, other accounts are locked from there too", async () => {
    for (let i = 0; i < 20; i++) {
      await attempt(`person${i}@example.org`, "wrong", "10.0.6.1");
    }
    compare.mockClear();
    expect(await attempt(USER.email, "correct", "10.0.6.1")).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("requests without a link or trusted browser don't lock the account, only their IP", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    for (let i = 0; i < 60; i++) {
      await authorizeCredentials({ email: USER.email, password: "wrong" }, loginRequest(`10.3.${i}.1`));
    }
    expect(await attempt(USER.email, "correct", "10.3.200.1")).not.toBeNull();

    for (let i = 0; i < 20; i++) {
      await authorizeCredentials({ email: USER.email, password: "wrong" }, loginRequest("10.4.0.1"));
    }
    expect(await attempt(USER.email, "correct", "10.4.0.1")).toBeNull();
  });
});
