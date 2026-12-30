/**
 * Security tests: access level of every API route
 *
 * Lists every handler under src/app/api/ with who may call it and calls it as
 * each role, including one the app doesn't know. A handler missing from the
 * list fails the test, so nobody can add a route without deciding its access.
 */
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { afterAll, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import type { NextRequest } from "next/server";
import {
  ADMIN_SESSION,
  EXPERT_TEAM_A,
  UNKNOWN_ROLE,
  VOLUNTEER_SESSION,
  createJsonRequest,
  createRequest,
  mockAuth,
  type MockSession,
} from "./helpers";
import { membership, person } from "../people";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";

/**
 * - public: everyone; what staff see beyond that, nobody else gets
 * - user: every logged-in person, for their own data
 * - staff: experts and admins
 * - admin: admins
 * - platformAdmin: admins with the right in the database
 * - cron: the cron secret, no session helps
 * - login: NextAuth itself
 */
type Access = "public" | "user" | "staff" | "admin" | "platformAdmin" | "cron" | "login";

const ACCESS: Record<string, Access> = {
  "POST /api/accounts": "public",
  "POST /api/accounts/join": "public",
  "POST /api/accounts/keep": "public",
  "POST /api/accounts/lookup": "public",
  "GET /api/actions": "public",
  "POST /api/actions": "staff",
  "PATCH /api/actions": "staff",
  "GET /api/actions/[id]": "public",
  "PUT /api/actions/[id]": "staff",
  "DELETE /api/actions/[id]": "admin",
  "GET /api/actions/[id]/calendar": "public",
  "GET /api/actions/[id]/calendar/google": "public",
  "POST /api/actions/[id]/cancel": "staff",
  "POST /api/actions/[id]/reactivate": "staff",
  "GET /api/actions/[id]/signups": "staff",
  "DELETE /api/actions/[id]/signups/[signupId]": "staff",
  "GET /api/actions/export": "staff",
  "POST /api/actions/import": "staff",
  "GET /api/actions/import-template": "staff",
  "GET /api/auth/[...nextauth]": "login",
  "POST /api/auth/[...nextauth]": "login",
  "POST /api/cron/cleanup-accounts": "cron",
  "POST /api/cron/cleanup-signups": "cron",
  "POST /api/cron/daily-summary": "cron",
  "POST /api/cron/send-reminders": "cron",
  "GET /api/districts": "public",
  "GET /api/health": "public",
  "POST /api/login-links": "public",
  "POST /api/login-links/lookup": "public",
  "GET /api/me": "user",
  "PATCH /api/me": "user",
  "DELETE /api/me": "user",
  "GET /api/me/chapters": "user",
  "PUT /api/me/language": "user",
  "PUT /api/me/password": "user",
  "GET /api/me/signups": "user",
  "PATCH /api/me/signups/[signupId]": "user",
  "DELETE /api/me/signups/[signupId]": "user",
  "GET /api/me/teams": "staff",
  "GET /api/platform/chapters": "platformAdmin",
  "POST /api/platform/chapters": "platformAdmin",
  "GET /api/platform/chapters/[id]": "platformAdmin",
  "PUT /api/platform/chapters/[id]/status": "platformAdmin",
  "GET /api/platform/chapters/[id]/settings": "platformAdmin",
  "PUT /api/platform/chapters/[id]/settings": "platformAdmin",
  "POST /api/signups": "public",
  "POST /api/password-links/lookup": "public",
  "POST /api/password-links/redeem": "public",
  "GET /api/signups/export": "staff",
  "POST /api/signups/lookup": "public",
  "POST /api/signups/unsubscribe": "public",
  "GET /api/statistics": "staff",
  "GET /api/statistics/export": "admin",
  "GET /api/teams": "staff",
  "POST /api/teams": "admin",
  "PUT /api/teams/[id]": "admin",
  "DELETE /api/teams/[id]": "admin",
  "GET /api/users": "staff",
  "POST /api/users": "admin",
  "GET /api/users/[id]": "admin",
  "PUT /api/users/[id]": "admin",
  "DELETE /api/users/[id]": "admin",
  "POST /api/users/[id]/password-link": "admin",
};

vi.mock("@/lib/auth", () => ({ auth: vi.fn(), handlers: { GET: vi.fn(), POST: vi.fn() } }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn(), findCity: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "groupBy", "findMany", "findUnique", "findFirst", "count", "create", "update", "updateMany", "delete"),
  signup: mockModel("signup", "findMany", "findUnique", "count", "deleteMany"),
  user: mockModel("user", "findUnique", "findMany", "create", "update", "updateMany", "deleteMany"),
  membership: mockModel("membership", "findMany", "findUnique", "count", "updateMany", "delete"),
  passwordToken: mockModel("passwordToken", "findUnique", "create", "deleteMany"),
  team: mockModel("team", "findMany", "findUnique", "count", "create", "update", "delete"),
  userTeam: mockModel("userTeam", "findMany", "createMany", "deleteMany"),
  district: mockModel("district", "findMany", "count"),
  chapterDomain: mockModel("chapterDomain", "findMany"),
  actionStatistic: mockModel("actionStatistic", "aggregate", "groupBy", "findMany"),
  actionStatisticTeam: mockModel("actionStatisticTeam", "findMany"),
  chapter: mockModel("chapter", "findUniqueOrThrow", "update", "findMany", "count"),
  loginToken: mockModel("loginToken", "findFirst", "deleteMany"),
  accountToken: mockModel("accountToken", "findFirst", "deleteMany"),
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const ACTION = {
  id: "id-1",
  title: "Infostand",
  description: null,
  date: new Date("2027-01-02"),
  startTime: "10:00",
  endTime: "12:00",
  address: "Turmstraße 1, Berlin",
  status: "ACTIVE",
  category: "INFO_STAND",
  contactName: "Erika Muster",
  contactEmail: "contact@test.de",
  contactPhone: "0301234567",
  // Created by the person whose role is unknown now (e.g. a former expert)
  createdById: UNKNOWN_ROLE.user.id,
  teams: [{ teamId: "team-a", team: { id: "team-a", name: "Team A" } }],
  signups: [],
  _count: { signups: 0 },
  updatedAt: new Date("2027-01-01"),
} satisfies MockRow<"action">;

const PERSON = person({ id: "id-1", firstName: "Person", lastName: null, email: "p@test.de", role: "EXPERT", mustChangePassword: false, platformAdmin: false, _count: { actions: 0 } });
const MEMBERSHIP = { ...membership({ role: "EXPERT" }), userId: "id-1", user: PERSON } as MockRow<"membership">;

// Every mocked database operation with its name, e.g. "action.findMany"
const OPERATIONS: [string, Mock][] = Object.entries(mockPrisma).flatMap(([model, operations]) =>
  typeof operations === "function"
    ? [[model, operations] as [string, Mock]]
    : Object.entries(operations as Record<string, Mock>).map(([name, mock]): [string, Mock] => [`${model}.${name}`, mock])
);

function databaseCalls(): [string, unknown][] {
  return OPERATIONS.flatMap(([name, mock]) => mock.mock.calls.map((args): [string, unknown] => [name, args]));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-01T09:00:00Z") });

  mockPrisma.action.findMany.mockResolvedValue([ACTION]);
  mockPrisma.action.findUnique.mockResolvedValue(ACTION);
  mockPrisma.action.count.mockResolvedValue(1);
  mockPrisma.action.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.signup.findMany.mockResolvedValue([]);
  mockPrisma.signup.count.mockResolvedValue(0);
  mockPrisma.signup.deleteMany.mockResolvedValue({ count: 1 });
  mockPrisma.action.groupBy.mockImplementation((async () => []) as never);
  mockPrisma.user.findUnique.mockResolvedValue(PERSON);
  mockPrisma.user.update.mockResolvedValue(PERSON);
  mockPrisma.user.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.user.deleteMany.mockResolvedValue({ count: 1 });
  mockPrisma.membership.findMany.mockResolvedValue([MEMBERSHIP]);
  mockPrisma.membership.findUnique.mockResolvedValue(MEMBERSHIP);
  mockPrisma.membership.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.membership.count.mockResolvedValue(1);
  mockPrisma.passwordToken.deleteMany.mockResolvedValue({ count: 0 });
  mockPrisma.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(mockPrisma));
  mockPrisma.team.findMany.mockResolvedValue([]);
  mockPrisma.team.findUnique.mockResolvedValue(null);
  mockPrisma.team.count.mockResolvedValue(0);
  mockPrisma.userTeam.findMany.mockResolvedValue([]);
  mockPrisma.district.findMany.mockResolvedValue([]);
  mockPrisma.user.findMany.mockResolvedValue([]);
  mockPrisma.chapterDomain.findMany.mockResolvedValue([]);
  mockPrisma.district.count.mockResolvedValue(0);
  mockPrisma.chapter.count.mockResolvedValue(0);
  mockPrisma.actionStatistic.aggregate.mockResolvedValue({ _sum: { signupCount: 0 } });
  mockPrisma.actionStatistic.groupBy.mockResolvedValue([]);
  mockPrisma.actionStatistic.findMany.mockResolvedValue([]);
  mockPrisma.actionStatisticTeam.findMany.mockResolvedValue([]);
});

afterAll(() => {
  vi.useRealTimers();
});

const API_DIR = path.join(process.cwd(), "src/app/api");
const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
type Handler = (req: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>;

// "/api/actions/[id]" → its route file
const routeFiles = new Map(
  readdirSync(API_DIR, { recursive: true, encoding: "utf8" })
    .filter((file) => path.basename(file) === "route.ts")
    .map((file) => [`/api/${path.dirname(file)}`, path.join(API_DIR, file)])
);

async function load(route: string) {
  return (await import(routeFiles.get(route)!)) as Record<string, Handler>;
}

async function call(key: string, session: MockSession | null) {
  const [method, route] = key.split(" ");
  await mockAuth(session);
  const url = route.replace(/\[\w+\]/g, "id-1");
  const req =
    method === "GET"
      ? createRequest(url)
      : key === "POST /api/actions/import"
        ? createRequest(url, { method, body: new FormData() })
        : createJsonRequest(url, {}, method);
  const handler = (await load(route))[method];
  return handler(req, { params: Promise.resolve({ id: "id-1", signupId: "id-1" }) });
}

const withAccess = (...levels: Access[]) => Object.keys(ACCESS).filter((key) => levels.includes(ACCESS[key]));

async function expectRefused(key: string, session: MockSession | null, statuses: number[]) {
  const res = await call(key, session);
  expect(statuses).toContain(res.status);
  // Refused before anything is read or written
  expect(databaseCalls()).toEqual([]);
}

async function expectAllowed(key: string, session: MockSession | null) {
  const res = await call(key, session);
  // An empty body may be rejected (400), but not the person; 500 would hide
  // a handler that never got to its answer
  expect([401, 403]).not.toContain(res.status);
  expect(res.status).toBeLessThan(500);
}

describe("access list", () => {
  it("names every handler under src/app/api/, and no others", async () => {
    const handlers: string[] = [];
    for (const route of routeFiles.keys()) {
      const exported = Object.keys(await load(route)).filter((name) => METHODS.includes(name));
      handlers.push(...exported.map((method) => `${method} ${route}`));
    }
    expect(handlers.sort()).toEqual(Object.keys(ACCESS).sort());
  });

  it("routes check the login through src/lib/require-role.ts, never with auth()", () => {
    const offenders = [...routeFiles]
      .filter(([route]) => route !== "/api/auth/[...nextauth]")
      .filter(([, file]) => /lib\/auth["']/.test(readFileSync(file, "utf8")))
      .map(([route]) => route);
    expect(offenders).toEqual([]);
  });
});

describe("staff routes", () => {
  it.each(withAccess("staff"))("%s", async (key) => {
    await expectRefused(key, null, [401]);
    await expectRefused(key, UNKNOWN_ROLE, [403]);
    await expectRefused(key, VOLUNTEER_SESSION, [403]);
    await expectAllowed(key, EXPERT_TEAM_A);
    await expectAllowed(key, ADMIN_SESSION);
  });
});

describe("admin routes", () => {
  it.each(withAccess("admin"))("%s", async (key) => {
    await expectRefused(key, null, [401]);
    await expectRefused(key, UNKNOWN_ROLE, [401, 403]);
    await expectRefused(key, VOLUNTEER_SESSION, [401, 403]);
    await expectRefused(key, EXPERT_TEAM_A, [401, 403]);
    await expectAllowed(key, ADMIN_SESSION);
  });
});

describe("platform admin routes", () => {
  it.each(withAccess("platformAdmin"))("%s", async (key) => {
    await expectRefused(key, null, [401]);
    for (const session of [UNKNOWN_ROLE, VOLUNTEER_SESSION, EXPERT_TEAM_A]) await expectRefused(key, session, [403]);

    // The right is read from the database, a flag in the session doesn't help
    mockPrisma.user.findUnique.mockResolvedValue(person({ role: "ADMIN", platformAdmin: false }));
    const res = await call(key, { user: { ...ADMIN_SESSION.user, platformAdmin: true } });
    expect(res.status).toBe(403);
    expect(databaseCalls().map(([name]) => name)).toEqual(["user.findUnique"]);

    mockPrisma.user.findUnique.mockResolvedValue(person({ role: "ADMIN", platformAdmin: true, _count: { actions: 0 } }));
    // What they do for a platform admin is tested with a real database, in isolation/
    mockPrisma.chapter.findMany.mockResolvedValue([]);
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue({ status: "DRAFT", privacyPolicyDate: null, domains: [] });
    mockPrisma.chapter.update.mockResolvedValue({ privacyPolicyDate: null });
    await expectAllowed(key, ADMIN_SESSION);
  });
});

describe("routes for every logged-in person", () => {
  it.each(withAccess("user"))("%s", async (key) => {
    await expectRefused(key, null, [401]);
    // Only volunteers delete their own account; by the role in the database,
    // which volunteer-accounts.test.ts tests
    if (key === "DELETE /api/me") return;
    for (const session of [UNKNOWN_ROLE, VOLUNTEER_SESSION, EXPERT_TEAM_A, ADMIN_SESSION]) {
      await expectAllowed(key, session);
    }
  });
});

describe("public routes", () => {
  it.each(withAccess("public"))("%s → a volunteer and an unknown role get exactly the public answer", async (key) => {
    const anonymous = await call(key, null);
    expect([401, 403]).not.toContain(anonymous.status);
    expect(anonymous.status).toBeLessThan(500);
    const publicBody = await anonymous.text();
    const publicCalls = databaseCalls();

    for (const session of [VOLUNTEER_SESSION, UNKNOWN_ROLE]) {
      OPERATIONS.forEach(([, mock]) => mock.mockClear());
      const res = await call(key, session);
      expect(res.status).toBe(anonymous.status);
      expect(await res.text()).toBe(publicBody);
      expect(databaseCalls()).toEqual(publicCalls);
    }
    expect(publicBody).not.toContain(ACTION.contactEmail);
  });
});

describe("cron routes", () => {
  it.each(withAccess("cron"))("%s → no session replaces the cron secret", async (key) => {
    for (const session of [null, UNKNOWN_ROLE, VOLUNTEER_SESSION, EXPERT_TEAM_A, ADMIN_SESSION]) {
      await expectRefused(key, session, [401]);
    }
  });
});
