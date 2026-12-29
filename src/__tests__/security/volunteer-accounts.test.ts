/**
 * Security tests: how volunteer accounts come into being, change role and end
 *
 * - POST /api/accounts: only with a working login link, one per address
 * - PUT /api/users/[id]: promotion and demotion
 * - DELETE /api/me: volunteers delete their own account, nobody else's
 */
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { Account } from "@/lib/members";
import {
  ADMIN_SESSION,
  EXPERT_TEAM_A,
  UNKNOWN_ROLE,
  VOLUNTEER_SESSION,
  createJsonRequest,
  mockAuth,
} from "./helpers";
import { fakePeople, membership, type Person } from "../people";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { field } from "../fields";
import { jsonOf } from "../response";
import { CONSENTED, fakeLoginTokens, newToken } from "./login-fakes";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));

const tokens = fakeLoginTokens();
const people = fakePeople();
const mockPrisma = people.withModels({
  team: mockModel("team", "count"),
  signup: mockModel("signup", "deleteMany", "updateMany"),
  loginToken: tokens.model,
  accountToken: mockModel("accountToken", "findFirst", "deleteMany"),
  passwordToken: mockModel("passwordToken", "create", "deleteMany"),
}) satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const ELSEWHERE = "0197a000-0000-7000-8000-0000000000bb";
let info: MockInstance<typeof console.info>;

beforeEach(() => {
  mockPrisma.team.count.mockResolvedValue(1);
  vi.resetModules();
  vi.clearAllMocks();
  info = vi.spyOn(console, "info").mockImplementation(() => {});
  tokens.reset();
  people.reset([]);
  sendEmail.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  info.mockRestore();
});

const auditLines = () =>
  info.mock.calls.map(([line]) => String(line)).filter((l) => l.startsWith("{")).map((l) => JSON.parse(l) as Record<string, unknown>);

describe("creating an account (POST /api/accounts)", () => {
  const EMAIL = "new@example.org";
  const BODY = { firstName: "Vera", lastName: "von der Volunteer", consent: "2027-01" };

  beforeEach(() => people.set([{ id: "u2", email: "inactive@example.org", role: "VOLUNTEER", active: false }]));

  async function create(body: Record<string, unknown>) {
    const { POST } = await import("@/app/api/accounts/route");
    return POST(createJsonRequest("/api/accounts", body));
  }

  it("with a working link, a name and consent: a volunteer without a password", async () => {
    const token = await newToken(EMAIL);
    expect((await create({ ...BODY, token, locale: "en", firstName: "  Vera " })).status).toBe(201);
    expect(mockPrisma.user.create.mock.calls[0][0].data).toEqual({
      email: EMAIL,
      firstName: "Vera",
      lastName: "von der Volunteer",
      phone: null,
      signalName: null,
      // Of the page, until the person chooses another one
      locale: "EN",
      memberships: { create: { chapterId: FIRST_CHAPTER_ID, role: "VOLUNTEER" } },
      password: null,
      lastActiveAt: expect.any(Date) as Date,
      consentAt: expect.any(Date) as Date,
      consentVersion: "2027-01",
    });
    // The page logs in with the same link right afterwards
    expect(tokens.rows()).toHaveLength(1);
    expect(auditLines().map((l) => l.event)).toEqual(["ACCOUNT_CREATED", "CONSENT_GIVEN"]);
    expect(JSON.stringify(auditLines())).not.toMatch(/new@example\.org|Vera/);
  });

  it("stores the version of the consent text the page showed", async () => {
    expect((await create({ ...BODY, token: await newToken(EMAIL), locale: "en", consent: "2027-01-en" })).status).toBe(201);
    expect(mockPrisma.user.create.mock.calls[0][0].data).toMatchObject({ locale: "EN", consentVersion: "2027-01-en" });
    expect(auditLines()).toContainEqual(expect.objectContaining({ event: "CONSENT_GIVEN", version: "2027-01-en" }));
  });

  it("address and role come from the link and the server, never from the request", async () => {
    const token = await newToken(EMAIL);
    await create({ ...BODY, token, email: "victim@example.org", role: "ADMIN", active: false, password: "x" });
    expect(people.get(EMAIL)).toMatchObject({ role: "VOLUNTEER", active: true, password: null });
    expect(people.get("victim@example.org")).toBeNull();
  });

  it("not without a working link", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const expired = await newToken(EMAIL);
    vi.advanceTimersByTime(15 * 60 * 1000);
    for (const token of [expired, "f".repeat(64)]) expect((await create({ ...BODY, token })).status).toBe(404);
    expect((await create(BODY)).status).toBe(400);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("not without a name or consent", async () => {
    const token = await newToken(EMAIL);
    for (const change of [{ firstName: "" }, { consent: undefined }, { consent: "" }, { consent: true }, { consent: "2020-01" }]) {
      expect((await create({ ...BODY, token, ...change })).status).toBe(400);
    }
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("parallel requests create one account", async () => {
    const token = await newToken(EMAIL);
    const results = await Promise.all(Array.from({ length: 5 }, () => create({ ...BODY, token })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 404, 404, 404, 404]);
  });

  it("an address with an inactive account can't get around that; the answer is that of a broken link", async () => {
    const res = await create({ ...BODY, token: await newToken("inactive@example.org") });
    const broken = await create({ ...BODY, token: "f".repeat(64) });
    expect(res.status).toBe(broken.status);
    expect(await res.text()).toBe(await broken.text());
  });

  it("limits guessing per IP", async () => {
    for (let i = 0; i < 20; i++) expect((await create({ ...BODY, token: "f".repeat(64) })).status).toBe(404);
    expect((await create({ ...BODY, token: await newToken(EMAIL) })).status).toBe(429);
  });
});

describe("using an account in another chapter, too (POST /api/accounts/join)", () => {
  const EMAIL = "elsewhere@example.org";
  const ACCOUNT = { id: "u1", email: EMAIL, firstName: "Vera", sessionVersion: 0, ...CONSENTED, consentVersion: "2026-12" } satisfies Person;
  const elsewhere = (role: "VOLUNTEER" | "EXPERT", active = true) => membership({ role, active, chapterId: ELSEWHERE });
  const stored = () => people.get(EMAIL)!;

  beforeEach(() => people.set([{ ...ACCOUNT, memberships: [elsewhere("VOLUNTEER")] }]));

  async function join(body: Record<string, unknown>) {
    const { POST } = await import("@/app/api/accounts/join/route");
    return POST(createJsonRequest("/api/accounts/join", body));
  }

  it("with a working link and consent: a volunteer here, nothing changes there", async () => {
    const token = await newToken(EMAIL);
    expect((await join({ token, consent: "2027-01", role: "ADMIN" })).status).toBe(201);
    expect(stored()).toMatchObject({ firstName: "Vera", role: "VOLUNTEER", active: true, consentVersion: "2027-01", lastActiveAt: expect.any(Date) as Date });
    expect(stored().memberships).toContainEqual(elsewhere("VOLUNTEER"));
    // The page logs in with the same link right afterwards
    expect(tokens.rows()).toHaveLength(1);
    expect(auditLines().map((l) => l.event)).toEqual(["MEMBERSHIP_CREATED", "CONSENT_GIVEN"]);
  });

  it("not without a working link or the current consent", async () => {
    const token = await newToken(EMAIL);
    for (const consent of [undefined, "", "2026-12"]) expect((await join({ token, consent })).status).toBe(400);
    expect((await join({ token: "f".repeat(64), consent: "2027-01" })).status).toBe(404);
    expect(stored().memberships).toHaveLength(1);
  });

  it("not for an address without an account, and not back into a chapter that has deactivated the person", async () => {
    expect((await join({ token: await newToken("nobody@example.org"), consent: "2027-01" })).status).toBe(404);
    people.set([{ ...ACCOUNT, role: "VOLUNTEER", active: false, memberships: [elsewhere("VOLUNTEER")] }]);
    expect((await join({ token: await newToken(EMAIL), consent: "2027-01" })).status).toBe(404);
    expect(stored()).toMatchObject({ active: false });
  });

  it("parallel requests create one membership", async () => {
    const token = await newToken(EMAIL);
    const results = await Promise.all(Array.from({ length: 4 }, () => join({ token, consent: "2027-01" })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 404, 404, 404]);
    expect(stored().memberships).toHaveLength(2);
  });

  it("an expert elsewhere is a volunteer here, but the link alone doesn't log them in", async () => {
    people.set([{ ...ACCOUNT, password: "hash", mustChangePassword: false, memberships: [elsewhere("EXPERT")] }]);
    expect((await join({ token: await newToken(EMAIL), consent: "2027-01" })).status).toBe(201);
    const { asMember, loginMethodOf } = await import("@/lib/members");
    const method = () => loginMethodOf(asMember(people.all()[0] as unknown as Account, FIRST_CHAPTER_ID)!);
    expect(method()).toBe("password");
    // Until they are deactivated there
    people.set([{ ...ACCOUNT, password: "hash", mustChangePassword: false, role: "VOLUNTEER", memberships: [elsewhere("EXPERT", false)] }]);
    expect(method()).toBe("link");
  });
});

describe("inviting someone who has an account in another chapter (POST /api/users)", () => {
  const EMAIL = "elsewhere@example.org";
  const ACCOUNT = { id: "u1", email: EMAIL, firstName: "Vera", lastName: "Real", sessionVersion: 4, ...CONSENTED } satisfies Person;

  async function invite(account: Person) {
    people.set([account]);
    await mockAuth(ADMIN_SESSION);
    const { POST } = await import("@/app/api/users/route");
    const res = await POST(createJsonRequest("/api/users", { firstName: "Typed", lastName: "Name", email: EMAIL, role: "EXPERT", teamIds: ["team-a"] }));
    expect(res.status).toBe(201);
    return jsonOf(res);
  }
  const elsewhere = (role: "VOLUNTEER" | "EXPERT") => membership({ role, chapterId: ELSEWHERE });

  it("an expert there keeps password, name and sessions, and is told", async () => {
    const answer = await invite({ ...ACCOUNT, password: "hash", mustChangePassword: false, memberships: [elsewhere("EXPERT")] });
    expect(answer).toMatchObject({ name: "Typed Name", mustChangePassword: true, invitationSent: true });
    expect(people.get(EMAIL)).toMatchObject({ firstName: "Vera", password: "hash", mustChangePassword: false, sessionVersion: 4, role: "EXPERT", teamIds: ["team-a"] });
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: EMAIL, type: "ACCOUNT_NOTICE" });
    expect(mockPrisma.passwordToken.create).not.toHaveBeenCalled();
  });

  it("a volunteer there gets a link to choose a password; the admin sees no difference", async () => {
    const answer = await invite({ ...ACCOUNT, password: null, mustChangePassword: false, memberships: [elsewhere("VOLUNTEER")] });
    expect(answer).toMatchObject({ name: "Typed Name", mustChangePassword: true, invitationSent: true });
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: EMAIL, type: "PASSWORD_LINK" });
  });
});

describe("changing the role (PUT /api/users/[id])", () => {
  const VOLUNTEER = {
    id: "user-1",
    firstName: "Vera",
    lastName: "Volunteer",
    email: "vera@example.org",
    role: "VOLUNTEER",
    active: true,
    password: null,
    sessionVersion: 1,
    mustChangePassword: false,
    ...CONSENTED,
  } satisfies Person;
  const EXPERT = { ...VOLUNTEER, role: "EXPERT", password: "$2b$12$hash", teamIds: ["team-b"] } satisfies Person;
  const stored = () => people.get("user-1")!;

  async function put(current: Person, body: Record<string, unknown>) {
    people.set([current]);
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/users/[id]/route");
    const res = await PUT(createJsonRequest("/api/users/user-1", body, "PUT"), { params: Promise.resolve({ id: "user-1" }) });
    return { body: await jsonOf(res), status: res.status };
  }

  it.each(["EXPERT", "ADMIN"] as const)("volunteer → %s: ends the sessions and sends a link to choose a password", async (role) => {
    const { status, body } = await put(VOLUNTEER, { role, teamIds: ["team-a"] });
    expect(status).toBe(200);
    expect(stored()).toMatchObject({ role, password: null, mustChangePassword: true, sessionVersion: 2, teamIds: role === "EXPERT" ? ["team-a"] : [] });
    expect(body).toMatchObject({ passwordLink: "sent" });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: VOLUNTEER.email, type: "PASSWORD_LINK" });
    // The link belongs to the new session version, otherwise it would never work
    expect(mockPrisma.passwordToken.create.mock.calls[0][0].data).toMatchObject({ userId: "user-1", sessionVersion: 2 });
  });

  it("a volunteer with a password from another chapter keeps it and is told", async () => {
    const elsewhere = membership({ role: "EXPERT", chapterId: ELSEWHERE });
    const { body } = await put({ ...VOLUNTEER, password: "hash", memberships: [elsewhere] }, { role: "EXPERT" });
    expect(stored()).toMatchObject({ role: "EXPERT", password: "hash", mustChangePassword: false, sessionVersion: 2 });
    expect(body).toMatchObject({ passwordLink: "sent" });
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ type: "ACCOUNT_NOTICE" });
  });

  it("tells the admin when that email could not be sent, or the account is inactive", async () => {
    sendEmail.mockResolvedValue(false);
    expect((await put(VOLUNTEER, { role: "EXPERT" })).body).toMatchObject({ passwordLink: "failed" });
    sendEmail.mockClear();
    expect((await put({ ...VOLUNTEER, active: false }, { role: "EXPERT" })).body).toMatchObject({ passwordLink: "inactive" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each(["EXPERT", "ADMIN"] as const)("%s → volunteer: password, teams and sessions are gone", async (role) => {
    const { status, body } = await put({ ...EXPERT, role, deletionNoticeSentAt: new Date() }, { role: "VOLUNTEER", teamIds: ["team-a"] });
    expect(status).toBe(200);
    expect(stored()).toMatchObject({
      role: "VOLUNTEER",
      password: null,
      mustChangePassword: false,
      sessionVersion: 2,
      teamIds: [],
      lastActiveAt: expect.any(Date) as Date,
      deletionNoticeSentAt: null,
      deletionReminderSentAt: null,
    });
    expect(mockPrisma.passwordToken.deleteMany).toHaveBeenCalledWith({ where: { chapterId: FIRST_CHAPTER_ID, userId: "user-1" } });
    expect(body).toMatchObject({ passwordLink: "notNeeded" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("an expert who still manages actions elsewhere keeps the password; the sessions end", async () => {
    await put({ ...EXPERT, memberships: [membership({ role: "ADMIN", chapterId: ELSEWHERE })] }, { role: "VOLUNTEER" });
    expect(stored()).toMatchObject({ role: "VOLUNTEER", password: "$2b$12$hash", sessionVersion: 2 });
  });

  it.each([
    ["expert ↔ admin", EXPERT, { role: "ADMIN" }],
    ["same role", VOLUNTEER, { role: "VOLUNTEER", lastName: "Neu" }],
  ])("%s: password and sessions stay as they are", async (_, current, change) => {
    const { body } = await put(current, change);
    const { password, sessionVersion, mustChangePassword } = current;
    expect(stored()).toMatchObject({ ...change, password, sessionVersion, mustChangePassword });
    expect(body).toMatchObject({ passwordLink: "notNeeded" });
  });

  it("first and last name are stored as entered; the last name may be removed", async () => {
    await put(VOLUNTEER, { firstName: "Vera", lastName: "von der Neu" });
    expect(stored()).toMatchObject({ firstName: "Vera", lastName: "von der Neu" });
    await put(VOLUNTEER, { lastName: "" });
    expect(stored()).toMatchObject({ firstName: "Vera", lastName: null });
  });

  it("name and address of someone in several chapters: not by an admin of one of them", async () => {
    const both = { ...EXPERT, memberships: [membership({ role: "EXPERT", chapterId: ELSEWHERE })] };
    for (const change of [{ lastName: "Neu" }, { email: "mine@example.org" }]) {
      const { status, body } = await put(both, change);
      expect(status).toBe(403);
      expect(body).toMatchObject({ code: "accountInOtherChapter" });
      expect(stored()).toMatchObject({ lastName: "Volunteer", email: EXPERT.email, sessionVersion: 1 });
    }
    // The form always sends both; role, status and teams stay open to them
    const { firstName, lastName, email } = both;
    expect((await put(both, { firstName, lastName, email, active: false })).status).toBe(200);
    expect(stored()).toMatchObject({ active: false });
  });

  it("before the person has been here, the typed name changes, not the one of the account", async () => {
    const invited = { ...membership({ role: "EXPERT" }), invitedFirstName: "Typed", invitedLastName: null };
    const pending = { ...EXPERT, role: undefined, teamIds: undefined, memberships: [invited, membership({ role: "EXPERT", chapterId: ELSEWHERE })] };
    const { status, body } = await put(pending, { firstName: "Better", lastName: "Typed" });
    expect(status).toBe(200);
    expect(body).toMatchObject({ name: "Better Typed" });
    expect(stored()).toMatchObject({ firstName: "Vera", lastName: "Volunteer" });
  });

  it("the answers never contain password, contact details, consent or last login", async () => {
    await mockAuth(ADMIN_SESSION);
    people.set([{ ...EXPERT, lastActiveAt: new Date(), phone: "030 1", signalName: "v.1", deletionNoticeSentAt: null }]);
    const { GET } = await import("@/app/api/users/[id]/route");
    const data = await jsonOf(await GET(createJsonRequest("/api/users/user-1", {}), { params: Promise.resolve({ id: "user-1" }) }));
    expect(data).toMatchObject({ email: EXPERT.email });
    for (const key of ["password", "phone", "signalName", "consentAt", "consentVersion", "lastActiveAt", "deletionNoticeSentAt", "memberships"] as const) {
      expect(data).not.toHaveProperty(field<MockRow<"user">>(key));
    }
  });
});

describe("deleting the own account (DELETE /api/me)", () => {
  const ME = VOLUNTEER_SESSION.user.id;
  const ACCOUNT = { id: ME, email: "v@example.org", firstName: "Vera", _count: { actions: 0 } } satisfies Person;

  async function deleteSelf() {
    const { DELETE } = await import("@/app/api/me/route");
    return DELETE();
  }

  it("a volunteer deletes their account and no other, in every chapter; open signups stay", async () => {
    await mockAuth(VOLUNTEER_SESSION);
    people.set([
      { ...ACCOUNT, role: "VOLUNTEER", memberships: [membership({ role: "VOLUNTEER", chapterId: ELSEWHERE })] },
      { ...ACCOUNT, id: "other", email: "o@example.org", role: "VOLUNTEER" },
    ]);
    expect((await deleteSelf()).status).toBe(200);
    expect(people.all().map(({ id }) => id)).toEqual(["other"]);
    expect(tokens.model.deleteMany).toHaveBeenCalledWith({ where: { email: "v@example.org" } });
    expect(mockPrisma.signup.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.signup.updateMany).not.toHaveBeenCalled();
    expect(auditLines()).toContainEqual(expect.objectContaining({ event: "USER_DELETED", actorId: ME, userId: ME, self: true }));
  });

  it("someone who created actions as an expert earlier is anonymized, the actions stay", async () => {
    await mockAuth(VOLUNTEER_SESSION);
    people.set([{ ...ACCOUNT, role: "VOLUNTEER", _count: { actions: 2 } }]);
    expect((await deleteSelf()).status).toBe(200);
    expect(people.get(ME)).toMatchObject({ memberships: [], password: null, consentAt: null, email: `${ME}@geloescht.invalid` });
  });

  it.each([EXPERT_TEAM_A, ADMIN_SESSION])("$user.role: refused", async (session) => {
    await mockAuth(session);
    people.set([{ ...ACCOUNT, id: session.user.id, role: session.user.role }]);
    const res = await deleteSelf();
    expect(res.status).toBe(403);
    expect(await jsonOf(res)).toMatchObject({ code: "staffCannotDeleteSelf" });
    // Neither the account nor its links are touched
    expect(people.get(session.user.id)).toMatchObject({ role: session.user.role });
    expect(tokens.model.deleteMany).not.toHaveBeenCalled();
  });

  it("the roles in the database decide, not the one in the session: here and in every other chapter", async () => {
    await mockAuth(VOLUNTEER_SESSION);
    people.set([{ ...ACCOUNT, role: "ADMIN" }]);
    expect((await deleteSelf()).status).toBe(403);
    people.set([{ ...ACCOUNT, role: "VOLUNTEER", memberships: [membership({ role: "EXPERT", chapterId: ELSEWHERE })] }]);
    expect((await deleteSelf()).status).toBe(403);
    await mockAuth(UNKNOWN_ROLE);
    people.set([{ ...ACCOUNT, id: UNKNOWN_ROLE.user.id, role: UNKNOWN_ROLE.user.role }]);
    expect((await deleteSelf()).status).toBe(403);
    expect(people.all()).toHaveLength(1);
    expect(tokens.model.deleteMany).not.toHaveBeenCalled();
  });

  it("without a session or account: 401", async () => {
    await mockAuth(null);
    expect((await deleteSelf()).status).toBe(401);
    await mockAuth(VOLUNTEER_SESSION);
    people.set([]);
    expect((await deleteSelf()).status).toBe(401);
  });
});
