/**
 * Security tests: the link "Konto anlegen" in the confirmation of a signup
 *
 * It works for 24 hours and only creates an account for an address that has
 * none, once. It never logs in, and the signup itself creates no account.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { Prisma } from "@prisma/client";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";
import { createJsonRequest } from "./helpers";
import { fakeLoginTokens } from "./login-fakes";

const loginTokens = fakeLoginTokens();
const mockPrisma = {
  user: mockModel("user", "findUnique", "create"),
  signup: mockModel("signup", "findFirst"),
  loginToken: loginTokens.model,
  accountToken: mockModel("accountToken", "create", "findFirst", "deleteMany"),
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const EMAIL = "sina@example.org";
const DETAILS = { firstName: "Sina Marie", lastName: "Signup", phone: "0170 1234567", signalName: "sina.42" };
const BODY = { ...DETAILS, consent: "2026-12" };

interface Row {
  tokenHash: string;
  email: string;
  expiresAt: Date;
}
let rows: Row[];
let accounts: Map<string, { active: boolean }>;
let info: MockInstance<typeof console.info>;

/** Equality and `gt`, like the database */
const matches = (where: Prisma.AccountTokenWhereInput | undefined) => (row: Row) => {
  const { tokenHash, email, expiresAt } = (where ?? {}) as { tokenHash?: string; email?: string; expiresAt?: { gt: Date } };
  return (
    (tokenHash === undefined || row.tokenHash === tokenHash) &&
    (email === undefined || row.email === email) &&
    (!expiresAt || row.expiresAt > expiresAt.gt)
  );
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_URL", "https://actions.example.org");
  info = vi.spyOn(console, "info").mockImplementation(() => {});
  loginTokens.reset();
  rows = [];
  accounts = new Map();
  mockPrisma.accountToken.create.mockImplementation(async ({ data }) => {
    rows.push(data as Row);
    return {};
  });
  mockPrisma.accountToken.findFirst.mockImplementation(async (args) => rows.find(matches(args?.where)) ?? null);
  mockPrisma.accountToken.deleteMany.mockImplementation(async (args) => {
    const before = rows.length;
    const match = matches(args?.where);
    rows = rows.filter((row) => !match(row));
    return { count: before - rows.length };
  });
  mockPrisma.user.findUnique.mockImplementation(async ({ where }) => accounts.get(where.email as string) ?? null);
  mockPrisma.user.create.mockImplementation(async ({ data }) => {
    if (accounts.has(data.email)) {
      throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });
    }
    accounts.set(data.email, { active: true });
    return { id: "new-1" };
  });
  mockPrisma.signup.findFirst.mockResolvedValue(DETAILS);
  mockPrisma.$transaction.mockImplementation((run: (tx: unknown) => Promise<unknown>) => run(mockPrisma));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  info.mockRestore();
});

const offer = async (email = EMAIL) => (await import("@/lib/account-link")).accountLinkFor(email);
async function newLinkToken(email = EMAIL) {
  const link = await offer(email);
  return new URLSearchParams(new URL(link!.url).hash.slice(1)).get("token")!;
}
async function create(body: Record<string, unknown>) {
  const { POST } = await import("@/app/api/accounts/route");
  return POST(createJsonRequest("/api/accounts", body));
}
async function lookup(token: string) {
  const { POST } = await import("@/app/api/accounts/lookup/route");
  return POST(createJsonRequest("/api/accounts/lookup", { token }));
}

describe("what the confirmation email offers", () => {
  it("without an account: a link that is stored only as a hash", async () => {
    const link = await offer();
    expect(link).toMatchObject({ kind: "create" });
    const url = new URL(link!.url);
    // Token and address are in the fragment, which reaches no server log
    expect(url.pathname + url.search).toBe("/login/create-account");
    expect(new URLSearchParams(url.hash.slice(1)).get("email")).toBe(EMAIL);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(new URLSearchParams(url.hash.slice(1)).get("token"));
  });

  it("with an account: the page of the account, and no token", async () => {
    accounts.set(EMAIL, { active: true });
    expect(await offer()).toEqual({ kind: "view", url: "https://actions.example.org/my-signups?email=sina%40example.org" });
    accounts.set(EMAIL, { active: false });
    expect(await offer()).toBeNull();
    expect(rows).toEqual([]);
  });

  it("a database error costs the offer, not the confirmation", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.user.findUnique.mockRejectedValue(new Error("gone"));
    expect(await offer()).toBeNull();
    error.mockRestore();
  });
});

describe("looking up the link", () => {
  it("gives the address and the details of the signup, and changes nothing", async () => {
    const token = await newLinkToken();
    for (let i = 0; i < 3; i++) expect(await jsonOf(await lookup(token))).toEqual({ email: EMAIL, details: DETAILS });
    expect(rows).toHaveLength(1);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("not once the address has an account, even a deactivated one", async () => {
    const token = await newLinkToken();
    accounts.set(EMAIL, { active: false });
    const res = await lookup(token);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe(await (await lookup("f".repeat(64))).text());
  });
});

describe("creating the account", () => {
  it("with the details the person has confirmed; the answer has a separate login token", async () => {
    const token = await newLinkToken();
    await newLinkToken();
    const res = await create({ ...BODY, token, phone: "", role: "ADMIN", email: "victim@example.org" });
    expect(res.status).toBe(201);
    expect(mockPrisma.user.create.mock.calls[0][0].data).toMatchObject({
      email: EMAIL,
      name: "Sina Marie Signup",
      firstName: "Sina Marie",
      lastName: "Signup",
      phone: null,
      signalName: "sina.42",
      role: "VOLUNTEER",
      password: null,
      consentVersion: "2026-12",
    });
    const { loginToken } = (await res.json()) as { loginToken: string };
    expect(loginToken).not.toBe(token);
    expect(loginTokens.rows()).toMatchObject([{ email: EMAIL }]);
    // All links from confirmations to this address are used up
    expect(rows).toEqual([]);
  });

  it("not without consent or with an invalid phone number", async () => {
    const token = await newLinkToken();
    for (const change of [{ consent: undefined }, { consent: "2020-01" }, { phone: "abc" }, { firstName: "" }]) {
      expect((await create({ ...BODY, token, ...change })).status).toBe(400);
    }
    expect(rows).toHaveLength(1);
  });

  it("the link works for 24 hours and once, also for parallel requests", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const early = await newLinkToken();
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 - 1);
    const results = await Promise.all(Array.from({ length: 4 }, () => create({ ...BODY, token: early })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 404, 404, 404]);

    const late = await newLinkToken("other@example.org");
    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect((await create({ ...BODY, token: late })).status).toBe(404);
    expect((await lookup(late)).status).toBe(404);
  });

  it("never touches an existing account or gives access to it", async () => {
    const token = await newLinkToken();
    accounts.set(EMAIL, { active: true });
    const res = await create({ ...BODY, token });
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain("loginToken");
    expect(loginTokens.rows()).toEqual([]);
  });

  it("isn't a login token", async () => {
    const { findLoginToken, redeemLoginToken } = await import("@/lib/login-link");
    const token = await newLinkToken();
    expect(await findLoginToken(token)).toBeNull();
    expect(await redeemLoginToken(token)).toBe(false);
  });
});
