/**
 * Security tests: login against password guessing and account detection
 *
 * - After 5 failed attempts per email (or 20 per IP) within 15 minutes,
 *   nothing is checked any more – even the right password doesn't help then.
 * - Every failed login costs one bcrypt comparison, also for unknown
 *   accounts, so the response time reveals nothing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";

const mockPrisma = { user: mockModel("user", "findUnique") } satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const compare = vi.fn<(password: string, hash: string) => Promise<boolean>>();
vi.mock("bcryptjs", () => ({ default: { compare: (password: string, hash: string) => compare(password, hash) } }));

const USER = {
  id: "u1",
  email: "expert@example.org",
  name: "Expert",
  role: "EXPERT",
  active: true,
  password: "$2b$12$echterhash",
  teams: [{ teamId: "t1" }],
} satisfies MockRow<"user">;

function req(ip: string) {
  return new Request("http://localhost:3000/api/auth/callback/credentials", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  mockPrisma.user.findUnique.mockResolvedValue(USER);
  compare.mockImplementation(async (pw: string, hash: string) => pw === "richtig" && hash === USER.password);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("login: limiting failed attempts", () => {
  it("right password → user with role and teams", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    const user = await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.0.0.1"));
    expect(user).toEqual({ id: "u1", email: USER.email, name: "Expert", role: "EXPERT", teamIds: ["t1"] });
  });

  it("after 5 failed attempts for an email from one IP, nothing from there is checked any more, not even the right password", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");

    for (let i = 0; i < 5; i++) {
      expect(await authorizeCredentials({ email: USER.email, password: "falsch" }, req("10.0.1.1"))).toBeNull();
    }
    compare.mockClear();

    const result = await authorizeCredentials({ email: "Expert@Example.org ", password: "richtig" }, req("10.0.1.1"));
    expect(result).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("failed attempts from a foreign IP do not lock the person out (login from their own IP works)", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    for (let i = 0; i < 5; i++) {
      await authorizeCredentials({ email: USER.email, password: "falsch" }, req("10.0.2.66"));
    }
    expect(await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.0.2.1"))).not.toBeNull();
  });

  it("after 50 failed attempts for an email from many IPs, the account is locked everywhere", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    for (let i = 0; i < 50; i++) {
      await authorizeCredentials({ email: USER.email, password: "falsch" }, req(`10.1.${Math.floor(i / 4)}.${i % 4}`));
    }
    compare.mockClear();
    expect(await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.2.0.1"))).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });

  it("lock expires after 15 minutes", async () => {
    vi.useFakeTimers();
    const { authorizeCredentials } = await import("@/lib/credentials");
    for (let i = 0; i < 5; i++) {
      await authorizeCredentials({ email: USER.email, password: "falsch" }, req("10.0.3.1"));
    }
    vi.advanceTimersByTime(15 * 60 * 1000 + 1);
    expect(await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.0.3.1"))).not.toBeNull();
  });

  it("successful login resets the counter of the email", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    for (let i = 0; i < 4; i++) {
      await authorizeCredentials({ email: USER.email, password: "falsch" }, req(`10.0.4.${i}`));
    }
    expect(await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.0.4.9"))).not.toBeNull();
    for (let i = 0; i < 4; i++) {
      await authorizeCredentials({ email: USER.email, password: "falsch" }, req(`10.0.5.${i}`));
    }
    expect(await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.0.5.9"))).not.toBeNull();
  });

  it("after 20 failed attempts from one IP, other accounts are locked from there too", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    for (let i = 0; i < 20; i++) {
      await authorizeCredentials({ email: `person${i}@example.org`, password: "falsch" }, req("10.0.6.1"));
    }
    compare.mockClear();
    expect(await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.0.6.1"))).toBeNull();
    expect(compare).not.toHaveBeenCalled();
  });
});

describe("login: response time reveals no accounts", () => {
  it("case and whitespace of the email do not matter", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    const user = await authorizeCredentials({ email: " Expert@Example.ORG ", password: "richtig" }, req("10.0.5.1"));
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "expert@example.org" } })
    );
    expect(user?.id).toBe("u1");
  });

  it("unknown email → still exactly one bcrypt comparison", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    mockPrisma.user.findUnique.mockResolvedValue(null);

    expect(await authorizeCredentials({ email: "niemand@example.org", password: "x" }, req("10.0.7.1"))).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare.mock.calls[0][1]).toMatch(/^\$2[aby]\$12\$/);
  });

  it("deactivated account → bcrypt against a dummy hash, no login even with the right password", async () => {
    const { authorizeCredentials } = await import("@/lib/credentials");
    mockPrisma.user.findUnique.mockResolvedValue({ ...USER, active: false });

    expect(await authorizeCredentials({ email: USER.email, password: "richtig" }, req("10.0.8.1"))).toBeNull();
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare.mock.calls[0][1]).not.toBe(USER.password);
  });
});
