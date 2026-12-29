/**
 * Security tests: how volunteer accounts come into being, change role and end
 *
 * - POST /api/accounts: only with a working login link, one per address
 * - PUT /api/users/[id]: promotion and demotion
 * - DELETE /api/me: volunteers delete their own account, nobody else's
 */
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { Prisma } from "@prisma/client";
import {
  ADMIN_SESSION,
  EXPERT_TEAM_A,
  UNKNOWN_ROLE,
  VOLUNTEER_SESSION,
  createJsonRequest,
  mockAuth,
} from "./helpers";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { field } from "../fields";
import { jsonOf } from "../response";
import { CONSENTED, fakeLoginTokens, newToken } from "./login-fakes";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));

const tokens = fakeLoginTokens();
const mockPrisma = {
  team: mockModel("team", "count"),
  user: mockModel("user", "findUnique", "create", "update", "updateMany", "deleteMany"),
  userTeam: mockModel("userTeam", "deleteMany"),
  signup: mockModel("signup", "deleteMany", "updateMany"),
  loginToken: tokens.model,
  accountToken: mockModel("accountToken", "findFirst", "deleteMany"),
  passwordToken: mockModel("passwordToken", "create", "deleteMany"),
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

let info: MockInstance<typeof console.info>;

beforeEach(() => {
  mockPrisma.team.count.mockResolvedValue(1);
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_URL", "https://actions.example.org");
  info = vi.spyOn(console, "info").mockImplementation(() => {});
  tokens.reset();
  sendEmail.mockResolvedValue(true);
  mockPrisma.$transaction.mockImplementation((run: (tx: unknown) => Promise<unknown>) => run(mockPrisma));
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
  const BODY = { firstName: "Vera", lastName: "von der Volunteer", consent: "2026-12" };
  let addresses: Set<string>;

  // Like the unique index on users.email
  beforeEach(() => {
    addresses = new Set(["inactive@example.org"]);
    mockPrisma.user.create.mockImplementation(async ({ data }) => {
      if (addresses.has(data.email)) {
        throw new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });
      }
      addresses.add(data.email);
      return { id: "new-1" };
    });
  });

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
      role: "VOLUNTEER",
      password: null,
      lastActiveAt: expect.any(Date) as Date,
      consentAt: expect.any(Date) as Date,
      consentVersion: "2026-12",
    });
    // The page logs in with the same link right afterwards
    expect(tokens.rows()).toHaveLength(1);
    expect(auditLines().map((l) => l.event)).toEqual(["ACCOUNT_CREATED", "CONSENT_GIVEN"]);
    expect(JSON.stringify(auditLines())).not.toMatch(/new@example\.org|Vera/);
  });

  it("stores the version of the consent text the page showed", async () => {
    expect((await create({ ...BODY, token: await newToken(EMAIL), locale: "en", consent: "2026-12-en" })).status).toBe(201);
    expect(mockPrisma.user.create.mock.calls[0][0].data).toMatchObject({ locale: "EN", consentVersion: "2026-12-en" });
    expect(auditLines()).toContainEqual(expect.objectContaining({ event: "CONSENT_GIVEN", version: "2026-12-en" }));
  });

  it("address and role come from the link and the server, never from the request", async () => {
    const token = await newToken(EMAIL);
    await create({ ...BODY, token, email: "victim@example.org", role: "ADMIN", active: false, password: "x" });
    expect(mockPrisma.user.create.mock.calls[0][0].data).toMatchObject({ email: EMAIL, role: "VOLUNTEER", password: null });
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
    teams: [],
    ...CONSENTED,
  } satisfies MockRow<"user">;
  const EXPERT = { ...VOLUNTEER, role: "EXPERT", password: "$2b$12$hash" } satisfies MockRow<"user">;

  async function put(current: MockRow<"user">, body: Record<string, unknown>) {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue(current);
    mockPrisma.user.update.mockImplementation(async ({ data }) => ({
      ...current,
      role: (data.role as typeof current.role) ?? current.role,
      mustChangePassword: data.mustChangePassword === true,
      sessionVersion: 2,
    }));
    const { PUT } = await import("@/app/api/users/[id]/route");
    const res = await PUT(createJsonRequest("/api/users/user-1", body, "PUT"), { params: Promise.resolve({ id: "user-1" }) });
    const [args] = mockPrisma.user.update.mock.calls[0];
    return { body: await jsonOf(res), status: res.status, args, data: args.data };
  }

  it.each(["EXPERT", "ADMIN"] as const)("volunteer → %s: ends the sessions and sends a link to choose a password", async (role) => {
    const { status, body, args, data } = await put(VOLUNTEER, { role, teamIds: ["team-a"] });
    expect(status).toBe(200);
    expect(args.where).toEqual({ id: "user-1", role: "VOLUNTEER" });
    expect(data).toMatchObject({ role, password: null, mustChangePassword: true, sessionVersion: { increment: 1 } });
    expect(data.teams).toEqual({
      deleteMany: { chapterId: FIRST_CHAPTER_ID },
      create: role === "EXPERT" ? [{ team: { connect: { id: "team-a", chapterId: FIRST_CHAPTER_ID } } }] : [],
    });
    expect(body).toMatchObject({ passwordLink: "sent" });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: VOLUNTEER.email, type: "PASSWORD_LINK" });
    // The link belongs to the new session version, otherwise it would never work
    expect(mockPrisma.passwordToken.create.mock.calls[0][0].data).toMatchObject({ userId: "user-1", sessionVersion: 2 });
  });

  it("tells the admin when that email could not be sent, or the account is inactive", async () => {
    sendEmail.mockResolvedValue(false);
    expect((await put(VOLUNTEER, { role: "EXPERT" })).body).toMatchObject({ passwordLink: "failed" });
    sendEmail.mockClear();
    expect((await put({ ...VOLUNTEER, active: false }, { role: "EXPERT" })).body).toMatchObject({ passwordLink: "inactive" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each(["EXPERT", "ADMIN"] as const)("%s → volunteer: password, teams and sessions are gone", async (role) => {
    const { status, body, data } = await put({ ...EXPERT, role }, { role: "VOLUNTEER", teamIds: ["team-a"] });
    expect(status).toBe(200);
    expect(data).toMatchObject({
      role: "VOLUNTEER",
      password: null,
      mustChangePassword: false,
      sessionVersion: { increment: 1 },
      teams: { deleteMany: {}, create: [] },
      passwordTokens: { deleteMany: {} },
      lastActiveAt: expect.any(Date) as Date,
      deletionNoticeSentAt: null,
      deletionReminderSentAt: null,
    });
    expect(body).toMatchObject({ passwordLink: "notNeeded" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["expert ↔ admin", EXPERT, { role: "ADMIN" }],
    ["same role", VOLUNTEER, { role: "VOLUNTEER", lastName: "Neu" }],
  ])("%s: password and sessions stay as they are", async (_, current, change) => {
    const { data, body } = await put(current, change);
    for (const key of ["password", "sessionVersion", "mustChangePassword"] as const) {
      expect(data).not.toHaveProperty(field<Prisma.UserUpdateInput>(key));
    }
    expect(body).toMatchObject({ passwordLink: "notNeeded" });
  });

  it("first and last name are stored as entered; the last name may be removed", async () => {
    expect((await put(VOLUNTEER, { firstName: "Vera", lastName: "von der Neu" })).data).toEqual({ firstName: "Vera", lastName: "von der Neu" });
    mockPrisma.user.update.mockClear();
    expect((await put(VOLUNTEER, { lastName: "" })).data).toEqual({ lastName: null });
  });

  it("the answers never contain password, contact details, consent or last login", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue({ ...EXPERT, lastActiveAt: new Date(), phone: "030 1", signalName: "v.1", deletionNoticeSentAt: null, _count: { actions: 0 } });
    const { GET } = await import("@/app/api/users/[id]/route");
    const data = await jsonOf(await GET(createJsonRequest("/api/users/user-1", {}), { params: Promise.resolve({ id: "user-1" }) }));
    expect(data).toMatchObject({ email: EXPERT.email });
    for (const key of ["password", "phone", "signalName", "consentAt", "consentVersion", "lastActiveAt", "deletionNoticeSentAt"] as const) {
      expect(data).not.toHaveProperty(field<MockRow<"user">>(key));
    }
  });
});

describe("deleting the own account (DELETE /api/me)", () => {
  const ME = VOLUNTEER_SESSION.user.id;

  async function deleteSelf() {
    const { DELETE } = await import("@/app/api/me/route");
    return DELETE();
  }

  // Like the database: the condition on the role is part of the statement
  function stored(user: MockRow<"user"> | null) {
    mockPrisma.user.findUnique.mockResolvedValue(user && { email: "v@example.org", _count: { actions: 0 }, ...user });
    const count = (where: Prisma.UserWhereInput | undefined) => ({ count: user && where?.role === user.role ? 1 : 0 });
    mockPrisma.user.deleteMany.mockImplementation(async (args) => count(args?.where));
    mockPrisma.user.updateMany.mockImplementation(async ({ where }) => count(where));
  }

  it("a volunteer deletes their account and no other; open signups stay", async () => {
    await mockAuth(VOLUNTEER_SESSION);
    stored({ role: "VOLUNTEER" });
    expect((await deleteSelf()).status).toBe(200);
    expect(mockPrisma.user.deleteMany.mock.calls).toEqual([[{ where: { id: ME, role: "VOLUNTEER" } }]]);
    expect(tokens.model.deleteMany).toHaveBeenCalledWith({ where: { email: "v@example.org" } });
    expect(mockPrisma.signup.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.signup.updateMany).not.toHaveBeenCalled();
    expect(auditLines()).toContainEqual(expect.objectContaining({ event: "USER_DELETED", actorId: ME, userId: ME, self: true }));
  });

  it("someone who created actions as an expert earlier is anonymized, the actions stay", async () => {
    await mockAuth(VOLUNTEER_SESSION);
    stored({ role: "VOLUNTEER", _count: { actions: 2 } });
    expect((await deleteSelf()).status).toBe(200);
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
    expect(mockPrisma.user.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: ME, role: "VOLUNTEER" },
      data: { active: false, password: null, consentAt: null, email: `${ME}@geloescht.invalid` },
    });
  });

  it.each([EXPERT_TEAM_A, ADMIN_SESSION])("$user.role: refused", async (session) => {
    await mockAuth(session);
    stored({ role: session.user.role });
    const res = await deleteSelf();
    expect(res.status).toBe(403);
    expect(await jsonOf(res)).toMatchObject({ code: "staffCannotDeleteSelf" });
    // Neither the account nor its links are touched
    expect(tokens.model.deleteMany).not.toHaveBeenCalled();
  });

  it("the role in the database decides, not the one in the session", async () => {
    await mockAuth(VOLUNTEER_SESSION);
    stored({ role: "ADMIN" });
    expect((await deleteSelf()).status).toBe(403);
    await mockAuth(UNKNOWN_ROLE);
    stored({ role: UNKNOWN_ROLE.user.role });
    expect((await deleteSelf()).status).toBe(403);
    expect(tokens.model.deleteMany).not.toHaveBeenCalled();
  });

  it("without a session or account: 401", async () => {
    await mockAuth(null);
    expect((await deleteSelf()).status).toBe(401);
    await mockAuth(VOLUNTEER_SESSION);
    stored(null);
    expect((await deleteSelf()).status).toBe(401);
  });
});
