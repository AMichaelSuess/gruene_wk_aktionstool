/**
 * Security tests: JWT invalidation on user deactivation (SEC-04)
 *
 * Checks that deactivated users lose access within 5 minutes.
 * The tests run against the jwt callback of the NextAuth configuration.
 */
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fakePeople, membership } from "../people";
import type { MockClient } from "../prisma-mock";

// The DB mock must be set before importing auth
const people = fakePeople();
const mockPrisma = people.withModels({}) satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

// next-auth must be mocked so that importing auth.ts doesn't start an initialization
vi.mock("next-auth", () => {
  let capturedCallbacks: Record<string, unknown> = {};
  return {
    default: vi.fn((config: { callbacks?: Record<string, unknown> }) => {
      if (config?.callbacks) {
        capturedCallbacks = config.callbacks;
      }
      return {
        handlers: {},
        signIn: vi.fn(),
        signOut: vi.fn(),
        auth: vi.fn(),
        __capturedCallbacks: capturedCallbacks,
      };
    }),
    __getCapturedCallbacks: () => capturedCallbacks,
  };
});

vi.mock("next-auth/providers/credentials", () => ({
  default: vi.fn(() => ({ id: "credentials", type: "credentials" })),
}));

vi.mock("bcryptjs", () => ({
  default: {
    compare: vi.fn(),
    hash: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  people.reset([]);
  vi.resetModules();
});

// Helper: extract the jwt callback from the auth configuration
async function getJwtCallback() {
  // set up the next-auth mock again so that capturedCallbacks gets filled
  const nextAuthModule = await import("next-auth");
  const NextAuth = nextAuthModule.default;

  let capturedCallbacks: Record<string, unknown> = {};
  (NextAuth as ReturnType<typeof vi.fn>).mockImplementation(
    (config: { callbacks?: Record<string, unknown> }) => {
      if (config?.callbacks) {
        capturedCallbacks = config.callbacks;
      }
      return {
        handlers: {},
        signIn: vi.fn(),
        signOut: vi.fn(),
        auth: vi.fn(),
      };
    }
  );

  // load auth.ts — triggers NextAuth(...), capturedCallbacks gets filled
  await import("@/lib/auth");

  return capturedCallbacks.jwt as (args: {
    token: Record<string, unknown>;
    user?: Record<string, unknown>;
  }) => Promise<Record<string, unknown> | null>;
}

const ELSEWHERE = "0197a000-0000-7000-8000-0000000000bb";
const USER_ID = "0197a000-0000-7000-8000-000000000301";

describe("JWT callback: lastChecked and user deactivation (SEC-04)", () => {
  it("Test 1: if token.lastChecked is undefined (legacy token), the DB check runs immediately and lastChecked is set", async () => {
    const jwt = await getJwtCallback();

    people.set([{
      id: USER_ID,
      firstName: "Erna",
      active: true,
      role: "EXPERT",
      sessionVersion: 0,
    }]);

    const token: Record<string, unknown> = {
      sub: USER_ID, chapterId: FIRST_CHAPTER_ID,
      loginAt: Date.now(),
      sessionVersion: 0,
      // lastChecked deliberately not set (legacy token)
    };

    const result = await jwt({ token });

    expect(mockPrisma.user.findUnique.mock.calls[0][0].where).toEqual({ id: USER_ID });
    expect(result).not.toBeNull();
    expect(typeof (result as Record<string, unknown>).lastChecked).toBe("number");
  });

  it("Test 2: if lastChecked is less than 5 minutes old, no DB check is done", async () => {
    const jwt = await getJwtCallback();

    const recentTimestamp = Date.now() - 2 * 60 * 1000; // 2 minutes ago
    const token: Record<string, unknown> = {
      sub: USER_ID, chapterId: FIRST_CHAPTER_ID,
      loginAt: Date.now(),
      sessionVersion: 0,
      lastChecked: recentTimestamp,
    };

    const result = await jwt({ token });

    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    expect(result).not.toBeNull();
    expect(result).toEqual(token); // token returned unchanged
  });

  it("Test 3: if lastChecked is more than 5 minutes old and user.active === true, lastChecked is updated", async () => {
    const jwt = await getJwtCallback();

    people.set([{
      id: USER_ID,
      firstName: "Erna",
      active: true,
      role: "EXPERT",
      sessionVersion: 0,
    }]);

    const oldTimestamp = Date.now() - 6 * 60 * 1000; // 6 minutes ago
    const token: Record<string, unknown> = {
      sub: USER_ID, chapterId: FIRST_CHAPTER_ID,
      loginAt: Date.now(),
      sessionVersion: 0,
      lastChecked: oldTimestamp,
    };

    const before = Date.now();
    const result = await jwt({ token });
    const after = Date.now();

    expect(mockPrisma.user.findUnique).toHaveBeenCalled();
    expect(result).not.toBeNull();
    const updatedTimestamp = (result as Record<string, unknown>).lastChecked as number;
    expect(updatedTimestamp).toBeGreaterThanOrEqual(before);
    expect(updatedTimestamp).toBeLessThanOrEqual(after);
  });

  it("Test 4: if lastChecked is more than 5 minutes old and user.active === false, null is returned", async () => {
    const jwt = await getJwtCallback();

    people.set([{
      id: USER_ID,
      firstName: "Erna",
      active: false,
      role: "EXPERT",
      sessionVersion: 0,
    }]);

    const oldTimestamp = Date.now() - 6 * 60 * 1000;
    const token: Record<string, unknown> = {
      sub: USER_ID, chapterId: FIRST_CHAPTER_ID,
      loginAt: Date.now(),
      sessionVersion: 0,
      lastChecked: oldTimestamp,
    };

    const result = await jwt({ token });

    expect(mockPrisma.user.findUnique).toHaveBeenCalled();
    expect(result).toBeNull();
  });

  it("Test 5: if lastChecked is more than 5 minutes old and the user is not found in the DB, null is returned", async () => {
    const jwt = await getJwtCallback();


    const oldTimestamp = Date.now() - 6 * 60 * 1000;
    const token: Record<string, unknown> = {
      sub: USER_ID, chapterId: FIRST_CHAPTER_ID,
      loginAt: Date.now(),
      sessionVersion: 0,
      lastChecked: oldTimestamp,
    };

    const result = await jwt({ token });

    expect(mockPrisma.user.findUnique).toHaveBeenCalled();
    expect(result).toBeNull();
  });

  it("Test 6: the re-check takes role and teams from the DB", async () => {
    const jwt = await getJwtCallback();

    people.set([{
      id: USER_ID,
      firstName: "Erna",
      active: true,
      role: "EXPERT",
      sessionVersion: 0,
      teamIds: ["a"],
    }]);

    const token: Record<string, unknown> = {
      sub: USER_ID, chapterId: FIRST_CHAPTER_ID,
      loginAt: Date.now(),
      sessionVersion: 0,
      role: "ADMIN",
      teamIds: ["a", "b"],
      lastChecked: Date.now() - 6 * 60 * 1000,
    };

    const result = (await jwt({ token })) as Record<string, unknown>;

    expect(result.role).toBe("EXPERT");
    expect(result.teamIds).toEqual(["a"]);
  });
});

describe("JWT callback: password change and maximum duration (F-3)", () => {
  const OLD = Date.now() - 6 * 60 * 1000;

  it("login sets sessionVersion and loginAt in the token", async () => {
    const jwt = await getJwtCallback();
    const result = (await jwt({
      token: { sub: USER_ID },
      user: { id: USER_ID, chapterId: FIRST_CHAPTER_ID, role: "EXPERT", teamIds: [], sessionVersion: 3 },
    })) as Record<string, unknown>;

    expect(result.sessionVersion).toBe(3);
    expect(typeof result.loginAt).toBe("number");
  });

  it("the forced password change reaches the token at login and with every re-check", async () => {
    const jwt = await getJwtCallback();
    const user = { id: USER_ID, chapterId: FIRST_CHAPTER_ID, role: "EXPERT", teamIds: [], sessionVersion: 3, mustChangePassword: true };
    expect(await jwt({ token: { sub: USER_ID }, user })).toMatchObject({ mustChangePassword: true });

    people.set([{
      id: USER_ID,
      firstName: "Erna",
      active: true,
      role: "EXPERT",
      sessionVersion: 0,
      mustChangePassword: true,
    }]);
    const token = { sub: USER_ID, chapterId: FIRST_CHAPTER_ID, loginAt: Date.now(), sessionVersion: 0, lastChecked: OLD };
    expect(await jwt({ token })).toMatchObject({ mustChangePassword: true });
  });

  it("password changed since login (different sessionVersion) → session ends", async () => {
    const jwt = await getJwtCallback();
    people.set([{
      id: USER_ID,
      firstName: "Erna",
      active: true,
      role: "EXPERT",
      sessionVersion: 1,
    }]);

    const result = await jwt({
      token: { sub: USER_ID, chapterId: FIRST_CHAPTER_ID, loginAt: Date.now(), sessionVersion: 0, lastChecked: OLD },
    });

    expect(result).toBeNull();
  });

  it("token from before sessionVersion → session ends", async () => {
    const jwt = await getJwtCallback();
    people.set([{
      id: USER_ID,
      firstName: "Erna",
      active: true,
      role: "EXPERT",
      sessionVersion: 0,
    }]);

    const result = await jwt({ token: { sub: USER_ID, chapterId: FIRST_CHAPTER_ID, loginAt: Date.now(), lastChecked: OLD } });

    expect(result).toBeNull();
  });

  it("login more than 7 days ago → session ends, even without a DB check", async () => {
    const jwt = await getJwtCallback();

    const result = await jwt({
      token: {
        sub: USER_ID, chapterId: FIRST_CHAPTER_ID,
        sessionVersion: 0,
        loginAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
        lastChecked: Date.now(),
      },
    });

    expect(result).toBeNull();
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("session from before the UUIDs → session ends at once, without asking the database", async () => {
    const jwt = await getJwtCallback();
    const token = { sub: "cmh8x2k3f0000v5l8abcd1234", role: "ADMIN", sessionVersion: 0, loginAt: Date.now(), lastChecked: Date.now() };
    expect(await jwt({ token })).toBeNull();
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ["of another chapter", { chapterId: ELSEWHERE }],
    ["from before the memberships", {}],
  ])("session %s → worth nothing here, also for someone who belongs to both", async (_, chapter) => {
    const jwt = await getJwtCallback();
    people.set([{ id: USER_ID, role: "VOLUNTEER", sessionVersion: 0, memberships: [membership({ role: "ADMIN", chapterId: ELSEWHERE })] }]);
    const token = { sub: USER_ID, ...chapter, role: "ADMIN", sessionVersion: 0, loginAt: Date.now(), lastChecked: Date.now() };
    expect(await jwt({ token })).toBeNull();
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("removed from the chapter → session ends with the next check, even if the account still exists elsewhere", async () => {
    const jwt = await getJwtCallback();
    people.set([{ id: USER_ID, sessionVersion: 0, memberships: [membership({ role: "ADMIN", chapterId: ELSEWHERE })] }]);
    expect(await jwt({ token: { sub: USER_ID, chapterId: FIRST_CHAPTER_ID, loginAt: Date.now(), sessionVersion: 0, lastChecked: OLD } })).toBeNull();
  });

  it("token without loginAt (issued before the maximum duration) → session ends", async () => {
    const jwt = await getJwtCallback();
    const result = await jwt({ token: { sub: USER_ID, chapterId: FIRST_CHAPTER_ID, sessionVersion: 0, lastChecked: Date.now() } });
    expect(result).toBeNull();
  });
});
