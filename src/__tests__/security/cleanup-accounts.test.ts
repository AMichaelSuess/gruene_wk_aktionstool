/**
 * Security tests: inactive volunteer accounts (GDPR)
 *
 * Notice after 12 months, reminder 7 days before, deletion 30 days after the
 * notice. Nothing is deleted without both emails sent, staff never, and a
 * login or "Konto behalten" at any moment stops it. Runs against a small
 * in-memory table that applies the conditions like the database would.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { Prisma, User } from "@prisma/client";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { jsonOf } from "../response";
import { createJsonRequest, createRequest } from "./helpers";

const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));

const mockPrisma = {
  user: mockModel("user", "findMany", "findUnique", "count", "updateMany", "deleteMany"),
  userTeam: mockModel("userTeam", "deleteMany"),
  loginToken: mockModel("loginToken", "deleteMany"),
  passwordToken: mockModel("passwordToken", "deleteMany"),
  signup: mockModel("signup", "deleteMany"),
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const CRON_SECRET = "test-cron-secret-0123456789abcdef";
const DAY = 24 * 60 * 60 * 1000;
const START = new Date("2028-01-10T03:00:00Z");

type Row = Pick<
  User,
  "id" | "email" | "firstName" | "lastName" | "role" | "active" | "lastActiveAt" | "createdAt" | "deletionNoticeSentAt" | "deletionReminderSentAt"
> & { _count: { actions: number } };
let users: Row[];

const user = (id: string, change: Partial<Row> = {}): Row => ({
  id,
  email: `${id}@test.de`,
  firstName: "Person",
  lastName: id,
  role: "VOLUNTEER",
  active: true,
  lastActiveAt: new Date("2027-01-10T02:00:00Z"),
  createdAt: new Date("2026-12-30T00:00:00Z"),
  deletionNoticeSentAt: null,
  deletionReminderSentAt: null,
  _count: { actions: 0 },
  ...change,
});

/** Equality, `lte` and OR. Any other condition fails the test instead of being ignored */
function matches(where: Prisma.UserWhereInput | undefined, row: Row): boolean {
  return Object.entries(where ?? {}).every(([key, wanted]) => {
    if (key === "OR") return (wanted as Prisma.UserWhereInput[]).some((w) => matches(w, row));
    const value = row[key as keyof Row];
    if (wanted instanceof Date) return value instanceof Date && value.getTime() === wanted.getTime();
    if (wanted !== null && typeof wanted === "object") {
      expect(Object.keys(wanted)).toEqual(["lte"]);
      return value instanceof Date && value <= (wanted as { lte: Date }).lte;
    }
    return value === wanted;
  });
}

let info: MockInstance<typeof console.info>;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret-test-secret-test-secret");
  vi.stubEnv("AUTH_SECRET", "");
  vi.stubEnv("NEXTAUTH_URL", "https://actions.example.org");
  vi.useFakeTimers({ toFake: ["Date"], now: START });
  // No pause between the emails
  vi.stubGlobal("setTimeout", (run: () => void) => queueMicrotask(run));
  info = vi.spyOn(console, "info").mockImplementation(() => {});
  sendEmail.mockResolvedValue(true);
  users = [user("inactive")];

  // Copies, like rows read from a database
  mockPrisma.user.findMany.mockImplementation(async (args) =>
    users.filter((u) => matches(args?.where, u)).map((u) => ({ ...u }))
  );
  mockPrisma.user.findUnique.mockImplementation(async ({ where }) => users.find((u) => u.id === where.id) ?? null);
  mockPrisma.user.count.mockImplementation(((args: Prisma.UserCountArgs) =>
    Promise.resolve(users.filter((u) => matches(args.where, u)).length)) as never);
  mockPrisma.user.updateMany.mockImplementation(async ({ where, data }) => {
    const found = users.filter((u) => matches(where, u));
    for (const u of found) Object.assign(u, data);
    return { count: found.length };
  });
  mockPrisma.user.deleteMany.mockImplementation(async (args) => {
    const before = users.length;
    users = users.filter((u) => !matches(args?.where, u));
    return { count: before - users.length };
  });
  mockPrisma.$transaction.mockImplementation((run: (tx: unknown) => Promise<unknown>) => run(mockPrisma));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  info.mockRestore();
});

const get = (id: string) => users.find((u) => u.id === id);
const inDays = (days: number) => vi.setSystemTime(START.getTime() + days * DAY);

async function run() {
  const { POST } = await import("@/app/api/cron/cleanup-accounts/route");
  const res = await POST(
    createRequest("/api/cron/cleanup-accounts", { method: "POST", headers: { Authorization: `Bearer ${CRON_SECRET}` } })
  );
  expect(res.status).toBe(200);
  return jsonOf(res);
}

async function keep(token: string) {
  const { POST } = await import("@/app/api/accounts/keep/route");
  return POST(createJsonRequest("/api/accounts/keep", { token }));
}
const tokenIn = (mail: { html: string }) => /keep-account#token=([\w.-]+)/.exec(mail.html)![1];
const lastMail = () => sendEmail.mock.calls.at(-1)![0];

describe("the usual course", () => {
  it("notice, reminder and deletion, each once, on the announced days", async () => {
    expect(await run()).toEqual({ notices: 1, reminders: 0, deleted: 0, failed: 0 });
    expect(lastMail()).toMatchObject({ to: "inactive@test.de", type: "ACCOUNT_DELETION_NOTICE" });
    expect(lastMail().html).toContain("löschen wir dein Konto am 9. Februar 2028.");

    for (const day of [1, 10, 22]) {
      inDays(day);
      expect(await run(), `day ${day}`).toMatchObject({ notices: 0, reminders: 0, deleted: 0 });
    }

    inDays(23);
    expect(await run()).toMatchObject({ reminders: 1, deleted: 0 });
    expect(lastMail().subject).toContain("Erinnerung");
    expect(lastMail().html).toContain("dein Konto am 9. Februar 2028.");

    for (const day of [24, 29]) {
      inDays(day);
      expect(await run(), `day ${day}`).toMatchObject({ reminders: 0, deleted: 0 });
    }
    expect(get("inactive")).toBeDefined();

    inDays(30);
    expect(await run()).toMatchObject({ deleted: 1 });
    expect(users).toEqual([]);
    expect(sendEmail).toHaveBeenCalledTimes(2);
    for (const [mail] of sendEmail.mock.calls) expect(mail.html).toContain("Hallo Person,");
    // Signups have their own rule
    expect(mockPrisma.signup.deleteMany).not.toHaveBeenCalled();
    // The audit log holds IDs only
    const log = info.mock.calls.map(([line]) => String(line)).join("\n");
    expect(log).toContain("USER_DELETED");
    expect(log).not.toMatch(/@test\.de|Person/);
  });

  it("not a day before the 12 months are over; without a recorded login the age of the account counts", async () => {
    users = [
      user("recent", { lastActiveAt: new Date("2027-01-10T03:00:01Z") }),
      user("never-logged-in", { lastActiveAt: null }),
      user("new", { lastActiveAt: null, createdAt: new Date("2028-01-01") }),
    ];
    await run();
    expect(sendEmail.mock.calls.map(([mail]) => mail.to)).toEqual(["never-logged-in@test.de"]);
  });

  it("someone who created actions as an expert earlier is anonymized", async () => {
    const sent = { deletionNoticeSentAt: START, deletionReminderSentAt: new Date(START.getTime() + 23 * DAY) };
    users = [user("former", { ...sent, _count: { actions: 2 } })];
    inDays(30);
    expect(await run()).toMatchObject({ deleted: 1 });
    expect(get("former")).toMatchObject({ active: false, email: "former@geloescht.invalid", deletionNoticeSentAt: null });
  });
});

describe("who is never touched", () => {
  it.each([
    ["expert", { role: "EXPERT" }],
    ["admin", { role: "ADMIN" }],
    ["deactivated account", { active: false }],
  ] as const)("%s", async (_, change) => {
    const due = { deletionNoticeSentAt: START, deletionReminderSentAt: START };
    users = [user("a", change), user("b", { ...change, ...due })];
    inDays(100);
    expect(await run()).toEqual({ notices: 0, reminders: 0, deleted: 0, failed: 0 });
    expect(users).toHaveLength(2);
  });
});

describe("no deletion without a sent notice and reminder", () => {
  it("a failed notice doesn't start the 30 days; the next run tries again", async () => {
    sendEmail.mockResolvedValue(false);
    for (const day of [0, 1, 40]) {
      inDays(day);
      expect(await run()).toEqual({ notices: 0, reminders: 0, deleted: 0, failed: 1 });
    }
    sendEmail.mockResolvedValue(true);
    expect(await run()).toMatchObject({ notices: 1 });
    expect(get("inactive")?.deletionNoticeSentAt).toEqual(new Date(START.getTime() + 40 * DAY));
  });

  it("a failed reminder delays the deletion, which then comes 7 days after it", async () => {
    await run();
    sendEmail.mockResolvedValue(false);
    for (const day of [23, 30, 34]) {
      inDays(day);
      expect(await run()).toMatchObject({ deleted: 0, failed: 1 });
    }
    sendEmail.mockResolvedValue(true);
    inDays(35);
    expect(await run()).toMatchObject({ reminders: 1, deleted: 0 });
    // The email names the later day
    expect(lastMail().html).toContain("dein Konto am 21. Februar 2028.");
    inDays(41);
    expect(await run()).toMatchObject({ deleted: 0 });
    inDays(42);
    expect(await run()).toMatchObject({ deleted: 1 });
  });

  it("one failure doesn't stop the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    users = [user("a"), user("b")];
    sendEmail.mockRejectedValueOnce(new Error("database gone"));
    expect(await run()).toMatchObject({ notices: 1, failed: 1 });
  });
});

describe("activity stops it", () => {
  /** An account whose notice and reminder are out, one day before its deletion */
  async function almostDeleted() {
    await run();
    const token = tokenIn(lastMail());
    inDays(23);
    await run();
    expect(tokenIn(lastMail())).toBe(token);
    inDays(29);
    return token;
  }

  it("keeping the account starts the 12 months again; the link works once", async () => {
    const token = await almostDeleted();
    expect((await keep(token)).status).toBe(200);
    expect(get("inactive")).toMatchObject({
      lastActiveAt: new Date(START.getTime() + 29 * DAY),
      deletionNoticeSentAt: null,
      deletionReminderSentAt: null,
    });
    inDays(31);
    expect(await run()).toMatchObject({ notices: 0, deleted: 0 });
    expect((await keep(token)).status).toBe(404);
  });

  it("a login while the job runs counts, at every step", async () => {
    const { activityFields } = await import("@/lib/account-cleanup");
    const logIn = () => Object.assign(get("inactive")!, activityFields());

    // While the notice is being sent
    sendEmail.mockImplementationOnce(async () => {
      logIn();
      return true;
    });
    await run();
    expect(get("inactive")?.deletionNoticeSentAt).toBeNull();

    // Between reading the list and deleting
    users = [user("inactive", { deletionNoticeSentAt: START, deletionReminderSentAt: START })];
    inDays(30);
    mockPrisma.user.findUnique.mockImplementationOnce(async () => {
      logIn();
      return { ...get("inactive")! };
    });
    expect(await run()).toMatchObject({ deleted: 0 });
    expect(get("inactive")).toBeDefined();
  });

  it("someone who logged in before their email was due gets none", async () => {
    users = [user("a"), user("b")];
    const { activityFields } = await import("@/lib/account-cleanup");
    sendEmail.mockImplementationOnce(async () => {
      Object.assign(get("b")!, activityFields());
      return true;
    });
    await run();
    expect(sendEmail.mock.calls.map(([mail]) => mail.to)).toEqual(["a@test.de"]);
  });
});

describe("the link to keep the account", () => {
  it("can't be forged, changed or used for another purpose", async () => {
    users = [user("inactive"), user("other", { deletionNoticeSentAt: START })];
    await run();
    const [id, time, signature] = tokenIn(lastMail()).split(".");
    const { signTrustedBrowser } = await import("@/lib/trusted-browser");
    const wrong = [
      "",
      "x",
      `other.${time}.${signature}`,
      `${id}.${Number(time) + 1}.${signature}`,
      `${id}.${time}.${signature.slice(0, -2)}AA`,
      `${id}.${time}.`,
      signTrustedBrowser({ userId: id, sessionVersion: 0 }),
    ];
    for (const token of wrong) expect((await keep(token)).status, token).toBe(404);
    expect(users.every((u) => u.deletionNoticeSentAt)).toBe(true);
  });

  it("does nothing for an account that became staff or was deactivated", async () => {
    await run();
    const token = tokenIn(lastMail());
    for (const change of [{ role: "EXPERT" }, { role: "VOLUNTEER", active: false }] as MockRow<"user">[]) {
      Object.assign(users[0], change);
      expect((await keep(token)).status).toBe(404);
    }
  });

  it("the answer shows no personal data and logs nobody in", async () => {
    await run();
    const res = await keep(tokenIn(lastMail()));
    expect(await jsonOf(res)).toEqual({ message: "Account kept" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});
