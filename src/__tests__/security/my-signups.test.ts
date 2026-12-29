/**
 * Security tests: "Meine Anmeldungen" (/api/me/signups)
 *
 * A signup belongs to the account with the same address. Everyone reads,
 * changes and withdraws only their own; someone else's looks like one that
 * doesn't exist. Runs against a small in-memory table, so every condition a
 * route leaves out shows up as access to a foreign signup.
 */
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { fakePeople } from "../people";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { field } from "../fields";
import { jsonOf } from "../response";
import { EXPERT_TEAM_A, VOLUNTEER_SESSION, createJsonRequest, createRequest, mockAuth, type MockSession } from "./helpers";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const people = fakePeople();
const mockPrisma = people.withModels({
  signup: mockModel("signup", "findMany", "findUnique", "updateMany", "delete"),
  emailLog: mockModel("emailLog", "create"),
}) satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

// Friday, 10:30 in Berlin
const NOW = new Date("2027-01-15T09:30:00Z");
const ACTION = {
  title: "Infostand",
  endTime: "12:00",
  address: "Markt 1",
  status: "ACTIVE",
  contactName: "Erna Kontakt",
  contactEmail: "contact@test.de",
  contactPhone: "030 1234567",
} satisfies MockRow<"action">;

interface Row {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  signalName: string | null;
  cancelToken: string;
  actionId: string;
  action: typeof ACTION & { id: string; date: Date; startTime: string };
}
let rows: Row[];
/** The address of an account in the database, which can differ from the one in the session */
const setEmail = (session: MockSession, email: string) => people.change(session.user.id, { email });

const row = (id: string, email: string, day: string, startTime = "10:00"): Row => ({
  id,
  email,
  firstName: "Vera",
  lastName: "Volunteer",
  phone: "030 1111111",
  signalName: null,
  cancelToken: `secret-${id}`,
  actionId: `action-${id}`,
  action: { ...ACTION, id: `action-${id}`, date: new Date(day), startTime },
});

const matches = (where: Prisma.SignupWhereInput | undefined) => (r: Row) => {
  const { id, email, ...unknown } = where ?? {};
  expect(unknown).toEqual({});
  const ids = typeof id === "string" ? [id] : id ? (id as { in: string[] }).in : null;
  return (!ids || ids.includes(r.id)) && (email === undefined || r.email === email);
};
/** Only the selected fields, like the database */
function pick(value: object, select: object | null | undefined): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(select ?? {}).map(([key, chosen]) => {
      const inner = (value as Record<string, unknown>)[key];
      return [key, chosen === true ? inner : pick(inner as object, (chosen as { select: object }).select)];
    })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  people.reset([
    { id: VOLUNTEER_SESSION.user.id, email: "vera@test.de", role: "VOLUNTEER" },
    { id: EXPERT_TEAM_A.user.id, email: "expert@test.de", role: "EXPERT" },
  ]);
  rows = [
    row("past", "vera@test.de", "2027-01-14"),
    row("started", "vera@test.de", "2027-01-15"),
    row("later-today", "vera@test.de", "2027-01-15", "11:00"),
    row("next-week", "vera@test.de", "2027-01-20"),
    row("foreign", "someone@test.de", "2027-01-20"),
    // "_" and "%" are wildcards in a case-insensitive comparison
    row("similar", "veraXtest@test.de", "2027-01-20"),
  ];
  mockPrisma.signup.findMany.mockImplementation(
    async (args) => rows.filter(matches(args?.where)).map((r) => pick(r, args?.select)) as MockRow<"signup">[]
  );
  mockPrisma.signup.findUnique.mockImplementation(async ({ where, select }) => {
    const found = rows.find(matches(where as Prisma.SignupWhereInput));
    return found ? (pick(found, select) as MockRow<"signup">) : null;
  });
  mockPrisma.signup.updateMany.mockImplementation(async ({ where, data }) => {
    const found = rows.filter(matches(where));
    for (const r of found) Object.assign(r, data);
    return { count: found.length };
  });
  mockPrisma.signup.delete.mockImplementation(async ({ where }) => {
    rows = rows.filter((r) => !matches(where as Prisma.SignupWhereInput)(r));
    return {};
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const ids = () => rows.map((r) => r.id);
const byId = (id: string) => rows.find((r) => r.id === id)!;
const DETAILS = { firstName: "Vera", lastName: "Neu", phone: "", signalName: "vera.12" };

async function list(session: MockSession | null = VOLUNTEER_SESSION) {
  await mockAuth(session);
  const { GET } = await import("@/app/api/me/signups/route");
  return GET();
}
async function change(signupId: string, body: Record<string, unknown>, session: MockSession = VOLUNTEER_SESSION) {
  await mockAuth(session);
  const { PATCH } = await import("@/app/api/me/signups/[signupId]/route");
  return PATCH(createJsonRequest(`/api/me/signups/${signupId}`, body, "PATCH"), { params: Promise.resolve({ signupId }) });
}
async function withdraw(signupId: string, session: MockSession = VOLUNTEER_SESSION) {
  await mockAuth(session);
  const { DELETE } = await import("@/app/api/me/signups/[signupId]/route");
  return DELETE(createRequest(`/api/me/signups/${signupId}`, { method: "DELETE" }), { params: Promise.resolve({ signupId }) });
}

describe("reading", () => {
  it("own signups, upcoming first, then the ones that have started", async () => {
    const data = await jsonOf(await list());
    expect(data).toMatchObject([
      { id: "later-today", started: false },
      { id: "next-week", started: false },
      { id: "started", started: true },
      { id: "past", started: true },
    ]);
  });

  it("never contains the token of the unsubscribe link", async () => {
    const text = await (await list()).text();
    expect(text).not.toContain(field<MockRow<"signup">>("cancelToken"));
    expect(text).not.toContain("secret-");
  });

  it("goes by the address in the database, not the one in the session", async () => {
    setEmail(VOLUNTEER_SESSION, "someone@test.de");
    expect(await jsonOf(await list())).toMatchObject([{ id: "foreign" }]);
  });

  it("compares the address exactly: no wildcards", async () => {
    setEmail(VOLUNTEER_SESSION, "vera_test@test.de");
    expect(await jsonOf(await list())).toEqual([]);
    expect(mockPrisma.signup.findMany.mock.calls[0][0]?.where).toEqual({ email: "vera_test@test.de" });
  });

  it("nothing for a deleted or deactivated account", async () => {
    people.set([]);
    expect((await list()).status).toBe(401);
    people.set([{ id: VOLUNTEER_SESSION.user.id, email: "vera@test.de", role: "VOLUNTEER", active: false }]);
    expect((await list()).status).toBe(401);
    expect((await withdraw("next-week")).status).toBe(401);
    expect((await change("next-week", DETAILS)).status).toBe(401);
    expect(ids()).toContain("next-week");
  });
});

describe("changing", () => {
  it("changes one signup and nothing else", async () => {
    expect((await change("next-week", { ...DETAILS, email: "x@test.de", actionId: "other" })).status).toBe(200);
    expect(byId("next-week")).toMatchObject({
      lastName: "Neu",
      phone: null,
      signalName: "vera.12",
      email: "vera@test.de",
      actionId: "action-next-week",
    });
    expect(rows.filter((r) => r.lastName === "Neu")).toHaveLength(1);
  });

  it("on request all upcoming ones, but none that has started and no foreign one", async () => {
    expect(await jsonOf(await change("next-week", { ...DETAILS, applyToAll: true }))).toEqual({ updated: 2 });
    expect(rows.filter((r) => r.lastName === "Neu").map((r) => r.id)).toEqual(["later-today", "next-week"]);
  });

  it.each(["started", "past"])("not once the action has begun (%s)", async (id) => {
    for (const applyToAll of [false, true]) {
      const res = await change(id, { ...DETAILS, applyToAll });
      expect(res.status).toBe(409);
      expect(await jsonOf(res)).toMatchObject({ code: "signupLocked" });
    }
    expect(mockPrisma.signup.updateMany).not.toHaveBeenCalled();
  });

  it.each([{ firstName: "V" }, { lastName: "" }, { signalName: "" }, { signalName: "vera" }, { phone: "abc" }, { firstName: "A\nB" }])(
    "rejects %o",
    async (wrong) => {
      expect((await change("next-week", { ...DETAILS, ...wrong })).status).toBe(400);
      expect(mockPrisma.signup.updateMany).not.toHaveBeenCalled();
    }
  );
});

describe("unsubscribing", () => {
  it("deletes the signup and writes the log entry the daily summary reads", async () => {
    expect((await withdraw("next-week")).status).toBe(200);
    expect(ids()).not.toContain("next-week");
    expect(mockPrisma.emailLog.create.mock.calls).toEqual([
      [
        {
          data: {
            chapterId: FIRST_CHAPTER_ID,
            type: "UNSUBSCRIBE",
            recipientEmail: "vera@test.de",
            actionId: "action-next-week",
            status: "UNSUBSCRIBED: Vera Volunteer",
          },
        },
      ],
    ]);
  });

  it("a second time: 404 and no second log entry", async () => {
    await withdraw("next-week");
    expect((await withdraw("next-week")).status).toBe(404);
    expect(mockPrisma.emailLog.create).toHaveBeenCalledTimes(1);
  });
});

describe("someone else's signup", () => {
  it.each([VOLUNTEER_SESSION, EXPERT_TEAM_A])("looks like one that doesn't exist, for $user.role too", async (session) => {
    const before = structuredClone(rows);
    for (const attempt of [withdraw, (id: string, s: MockSession) => change(id, DETAILS, s)]) {
      const foreign = await attempt("foreign", session);
      const missing = await attempt("does-not-exist", session);
      expect(foreign.status).toBe(404);
      expect(await foreign.text()).toBe(await missing.text());
    }
    expect(rows).toEqual(before);
    expect(mockPrisma.emailLog.create).not.toHaveBeenCalled();
  });
});
