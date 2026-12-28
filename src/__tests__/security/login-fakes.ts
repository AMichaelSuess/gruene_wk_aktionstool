/**
 * In-memory stand-ins for what the login needs: the tables of login tokens and
 * accounts, and the cookies of one browser. The test mocks `@/lib/db` and `next/headers` and
 * wires them to these.
 */
import type { Prisma } from "@prisma/client";
import { vi } from "vitest";
import { mockModel, type MockRow } from "../prisma-mock";

interface TokenRow {
  tokenHash: string;
  email: string;
  failedAttempts: number;
  expiresAt: Date;
}

/** Applies the conditions of src/lib/login-link.ts like the database would */
export function fakeLoginTokens() {
  const model = mockModel("loginToken", "create", "findFirst", "updateMany", "deleteMany");
  let rows: TokenRow[] = [];

  const matches = (where: Prisma.LoginTokenWhereInput | undefined) => (row: TokenRow) => {
    const { tokenHash, expiresAt, failedAttempts } = (where ?? {}) as {
      tokenHash: string;
      expiresAt?: { gt: Date };
      failedAttempts?: { lt: number };
    };
    return (
      row.tokenHash === tokenHash &&
      (!expiresAt || row.expiresAt > expiresAt.gt) &&
      (!failedAttempts || row.failedAttempts < failedAttempts.lt)
    );
  };

  /** Call in beforeEach, after clearing the mocks */
  function reset() {
    rows = [];
    model.create.mockImplementation(async ({ data }) => {
      const row = { failedAttempts: 0, ...data } as TokenRow;
      rows.push(row);
      return row;
    });
    model.findFirst.mockImplementation(async ({ where }) => rows.find(matches(where)) ?? null);
    model.updateMany.mockImplementation(async ({ where }) => {
      const found = rows.filter(matches(where));
      for (const row of found) row.failedAttempts++;
      return { count: found.length };
    });
    model.deleteMany.mockImplementation(async (args) => {
      const before = rows.length;
      const match = matches(args?.where);
      rows = rows.filter((row) => !match(row));
      return { count: before - rows.length };
    });
  }

  return { model, reset, rows: () => rows };
}

/** Consent given long ago: the login doesn't ask again */
export const CONSENTED = {
  consentAt: new Date("2026-12-01T10:00:00Z"),
  consentVersion: "2026-12",
} satisfies MockRow<"user">;

/**
 * `user.updateMany` as the login uses it: changes the accounts in the list that
 * still match every condition, like the database would.
 */
export function updateUsers(users: MockRow<"user">[]) {
  return async ({ where, data }: Prisma.UserUpdateManyArgs) => {
    let count = 0;
    users.forEach((user, i) => {
      const values: Record<string, unknown> = { ...user };
      if (!Object.entries(where ?? {}).every(([key, value]) => values[key] === value)) return;
      users[i] = { ...user, ...(data as MockRow<"user">) };
      count++;
    });
    return { count };
  };
}

/** The cookies of one browser, for `vi.mock("next/headers")` */
export function fakeCookies() {
  const jar = new Map<string, string>();
  const set = vi.fn((name: string, value: string, _options: Record<string, unknown>) => {
    jar.set(name, value);
  });
  return {
    jar,
    set,
    cookies: async () => ({
      get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
      set,
    }),
  };
}

/** The request NextAuth passes to the check, from the given IP */
export function loginRequest(ip = "10.0.0.1") {
  return new Request("http://localhost:3000/api/auth/callback/credentials", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
  });
}

/** Creates a login link like the email contains it and returns its token */
export async function newToken(email: string): Promise<string> {
  const { createLoginLink } = await import("@/lib/login-link");
  return new URL(await createLoginLink("de", email)).hash.replace("#token=", "");
}
