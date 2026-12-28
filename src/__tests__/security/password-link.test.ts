/**
 * Security tests: links to choose a password (invitation and reset)
 *
 * Only an admin can send one, to the address of the account. It sets the
 * password of that account once, and never opens anything else.
 */
import { createHash } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { Role } from "@prisma/client";
import { ADMIN_SESSION, createJsonRequest, mockAuth } from "./helpers";
import { CONSENTED, fakeCookies, fakeLoginTokens, loginRequest } from "./login-fakes";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { field } from "../fields";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));
// Readable instead of slow
vi.mock("bcryptjs", () => ({
  default: {
    hash: async (password: string) => `hash:${password}`,
    compare: async (password: string, hash: string) => hash === `hash:${password}`,
  },
}));
const browser = fakeCookies();
vi.mock("next/headers", () => ({ cookies: () => browser.cookies() }));

const loginTokens = fakeLoginTokens();
const mockPrisma = {
  user: mockModel("user", "findUnique", "create", "update", "updateMany"),
  passwordToken: mockModel("passwordToken", "create", "deleteMany", "findUnique"),
  loginToken: loginTokens.model,
  $transaction: vi.fn(),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const PERSON = {
  id: "u1",
  firstName: "Erna",
  lastName: "Kontakt",
  email: "erna@example.org",
  role: "EXPERT",
  active: true,
  password: "hash:old-password-1",
  sessionVersion: 3,
  mustChangePassword: false,
  teams: [],
  ...CONSENTED,
} satisfies MockRow<"user">;
const NEW_PASSWORD = "brand-new-password";
const HOUR = 60 * 60 * 1000;

interface Row {
  tokenHash: string;
  userId: string;
  sessionVersion: number;
  expiresAt: Date;
}
let rows: Row[];
let person: Omit<typeof PERSON, "role" | "active" | "mustChangePassword" | "consentAt" | "consentVersion"> & {
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
  consentAt: Date | null;
  consentVersion: string | null;
};
let info: MockInstance<typeof console.info>;

beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret-with-at-least-32-characters!!");
  vi.stubEnv("NEXTAUTH_URL", "https://actions.example.org");
  info = vi.spyOn(console, "info").mockImplementation(() => {});
  await mockAuth(ADMIN_SESSION);
  sendEmail.mockResolvedValue(true);
  loginTokens.reset();
  rows = [];
  person = { ...PERSON };

  mockPrisma.$transaction.mockImplementation((run: (tx: typeof mockPrisma) => unknown) => run(mockPrisma));
  mockPrisma.user.findUnique.mockImplementation(async ({ where }) =>
    where.id === person.id || where.email === person.email ? { ...person } : null
  );
  mockPrisma.user.updateMany.mockImplementation(async ({ where, data }) => {
    if (
      where!.id !== person.id ||
      where!.role !== person.role ||
      !person.active ||
      where!.sessionVersion !== person.sessionVersion
    ) {
      return { count: 0 };
    }
    if (data.consentAt) Object.assign(person, { consentAt: data.consentAt, consentVersion: data.consentVersion });
    // Without a new password it is a login
    if (data.password === undefined) return { count: 1 };
    person.password = data.password as string;
    person.mustChangePassword = data.mustChangePassword as boolean;
    person.sessionVersion++;
    return { count: 1 };
  });
  mockPrisma.passwordToken.create.mockImplementation(async ({ data }) => {
    rows.push(data as Row);
    return data as Row;
  });
  mockPrisma.passwordToken.findUnique.mockImplementation(async ({ where }) => {
    const row = rows.find((r) => r.tokenHash === where.tokenHash);
    return row ? { ...row, user: { ...person } } : null;
  });
  mockPrisma.passwordToken.deleteMany.mockImplementation(async (args) => {
    const where = args!.where as Partial<Row>;
    const before = rows.length;
    rows = rows.filter((r) => r.userId !== where.userId || (where.tokenHash !== undefined && r.tokenHash !== where.tokenHash));
    return { count: before - rows.length };
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  info.mockRestore();
});

async function send(id = person.id) {
  const { POST } = await import("@/app/api/users/[id]/password-link/route");
  return POST(createJsonRequest("/api/users/x/password-link", {}), { params: Promise.resolve({ id }) });
}

/** Sends a link and returns its token, as the person finds it in the email */
async function sentToken(): Promise<string> {
  await send();
  return /\/login\/set-password#token=([0-9a-f]{64})"/.exec(sendEmail.mock.calls.at(-1)![0].html)![1];
}

async function lookup(token: string) {
  const { POST } = await import("@/app/api/password-links/lookup/route");
  return POST(createJsonRequest("/api/password-links/lookup", { token }));
}

async function redeem(token: string, newPassword = NEW_PASSWORD, consent?: string) {
  const { POST } = await import("@/app/api/password-links/redeem/route");
  return POST(createJsonRequest("/api/password-links/redeem", { token, newPassword, consent }));
}

async function login(credentials: Record<string, string>) {
  const { authorizeCredentials } = await import("@/lib/credentials");
  return authorizeCredentials(credentials, loginRequest());
}

const auditLines = () =>
  info.mock.calls.map(([line]) => String(line)).filter((l) => l.startsWith("{")).map((l) => JSON.parse(l) as Record<string, unknown>);

describe("sending the link", () => {
  it("goes to the address of the account; the database holds only the hash, the log no token", async () => {
    const token = await sentToken();
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: PERSON.email, type: "PASSWORD_LINK" });
    expect(sendEmail.mock.calls[0][0].html).toContain("Hallo Erna,");
    expect(rows).toMatchObject([{ tokenHash: createHash("sha256").update(token).digest("hex"), userId: "u1", sessionVersion: 3 }]);
    expect(JSON.stringify(info.mock.calls)).not.toMatch(new RegExp(`${token}|${PERSON.email}`));
    expect(auditLines()).toContainEqual(
      expect.objectContaining({ event: "PASSWORD_LINK_SENT", actorId: ADMIN_SESSION.user.id, userId: "u1", sent: true })
    );
  });

  it("changes nothing for the person: the old password keeps working", async () => {
    await send();
    expect(person).toEqual(PERSON);
  });

  it("a reset is valid for 24 hours, an invitation for 7 days", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await send();
    expect(rows[0].expiresAt.getTime() - Date.now()).toBe(24 * HOUR);
    person.mustChangePassword = true;
    await send();
    expect(rows[0].expiresAt.getTime() - Date.now()).toBe(7 * 24 * HOUR);
  });

  it("only the newest link works", async () => {
    const first = await sentToken();
    const second = await sentToken();
    expect((await lookup(first)).status).toBe(404);
    expect((await lookup(second)).status).toBe(200);
  });

  it("tells the admin when the email could not be sent", async () => {
    sendEmail.mockResolvedValue(false);
    expect(await jsonOf(await send())).toEqual({ sent: false });
  });

  it("not for oneself, inactive accounts, unknown roles or unknown people", async () => {
    expect((await send(ADMIN_SESSION.user.id)).status).toBe(400);
    person.active = false;
    expect((await send()).status).toBe(400);
    person = { ...PERSON, role: "UNKNOWN" as string as Role };
    expect((await send()).status).toBe(400);
    expect((await send("nobody")).status).toBe(404);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(rows).toEqual([]);
  });
});

describe("a new account", () => {
  async function create() {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValue({ ...PERSON, mustChangePassword: true });
    const { POST } = await import("@/app/api/users/route");
    return POST(createJsonRequest("/api/users", { firstName: "Erna", lastName: "", email: PERSON.email, role: "EXPERT", password: NEW_PASSWORD }));
  }

  it("gets an invitation and a password nobody knows, whatever the admin sends", async () => {
    const res = await create();
    expect(res.status).toBe(201);
    expect(await jsonOf(res)).toMatchObject({ invitationSent: true });
    const { data } = mockPrisma.user.create.mock.calls[0][0];
    expect(data.mustChangePassword).toBe(true);
    expect(data.password).toMatch(/^hash:[0-9a-f]{64}$/);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].subject).toContain("Dein Konto");
    expect(sendEmail.mock.calls[0][0].html).toContain("Hallo Erna,");
  });

  it("exists even if the invitation fails, and the admin is told", async () => {
    mockPrisma.passwordToken.create.mockRejectedValueOnce(new Error("database gone"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await create();
    expect(res.status).toBe(201);
    expect(await jsonOf(res)).toMatchObject({ invitationSent: false });
    error.mockRestore();
  });
});

describe("choosing the password", () => {
  it("looking up the link names the account and changes nothing", async () => {
    const token = await sentToken();
    const before = structuredClone(rows);
    for (let i = 0; i < 3; i++) expect(await jsonOf(await lookup(token))).toEqual({ email: PERSON.email, needsConsent: false });
    expect(rows).toEqual(before);
    expect(person).toEqual(PERSON);
  });

  it("sets it, ends all sessions, and the person is told", async () => {
    const res = await redeem(await sentToken());
    expect(res.status).toBe(200);
    expect(person).toMatchObject({ password: `hash:${NEW_PASSWORD}`, mustChangePassword: false, sessionVersion: 4 });
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(2));
    expect(sendEmail.mock.calls[1][0]).toMatchObject({ to: PERSON.email, type: "ACCOUNT_NOTICE" });
    expect(sendEmail.mock.calls[1][0].html).toContain("Hallo Erna,");
    expect(await jsonOf(res)).not.toHaveProperty(field<MockRow<"user">>("password"));
  });

  it("the answer logs in once, together with the new password only", async () => {
    const { loginToken } = await jsonOf(await redeem(await sentToken()));
    expect(await login({ token: loginToken, password: "old-password-1" })).toBeNull();
    expect(await login({ token: loginToken, password: NEW_PASSWORD })).toMatchObject({ id: "u1", mustChangePassword: false });
    expect(await login({ token: loginToken, password: NEW_PASSWORD })).toBeNull();
  });

  it("works right after 5 wrong passwords: the lockout belonged to the old one", async () => {
    const { createLoginToken } = await import("@/lib/login-link");
    const guesses = await createLoginToken(PERSON.email);
    for (let i = 0; i < 5; i++) await login({ token: guesses, password: "wrong" });
    expect(await login({ token: await createLoginToken(PERSON.email), password: "old-password-1" })).toBeNull();

    const { loginToken } = await jsonOf(await redeem(await sentToken()));
    expect(await login({ token: loginToken, password: NEW_PASSWORD })).toMatchObject({ id: "u1" });
  });

  it("works once, also for two requests at the same moment", async () => {
    const token = await sentToken();
    const results = await Promise.all([redeem(token), redeem(token, "another-password")]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 404]);
    expect((await redeem(token)).status).toBe(404);
    expect(person.sessionVersion).toBe(4);
  });

  it("a password that is too short is refused, the link still works", async () => {
    const token = await sentToken();
    expect((await redeem(token, "short")).status).toBe(400);
    expect((await redeem(token)).status).toBe(200);
  });

  it.each<[string, () => void]>([
    ["expired", () => vi.advanceTimersByTime(24 * HOUR)],
    ["account deactivated", () => (person.active = false)],
    ["address or password changed since", () => person.sessionVersion++],
    ["role unknown", () => (person.role = "UNKNOWN" as string as Role)],
  ])("no longer works: %s", async (_, change) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const token = await sentToken();
    change();
    expect((await lookup(token)).status).toBe(404);
    expect((await redeem(token)).status).toBe(404);
    expect(person.password).toBe(PERSON.password);
  });

  it("a login link can't set a password, and a password link can't log in", async () => {
    const { createLoginToken } = await import("@/lib/login-link");
    expect((await redeem(await createLoginToken(PERSON.email))).status).toBe(404);
    expect(await login({ token: await sentToken(), password: "old-password-1" })).toBeNull();
    expect(person).toEqual(PERSON);
  });

  it("without earlier consent the page asks for it, and nothing happens before the person agrees", async () => {
    Object.assign(person, { consentAt: null, consentVersion: null });
    const token = await sentToken();
    expect(await jsonOf(await lookup(token))).toEqual({ email: PERSON.email, needsConsent: true });

    const refused = await redeem(token);
    expect(refused.status).toBe(400);
    expect(await jsonOf(refused)).toMatchObject({ issues: [{ field: "consent", rule: "required" }] });
    expect((await redeem(token, NEW_PASSWORD, "an-older-text")).status).toBe(400);
    expect(person).toMatchObject({ password: PERSON.password, consentAt: null, sessionVersion: 3 });

    const res = await redeem(token, NEW_PASSWORD, "2026-12");
    expect(res.status).toBe(200);
    expect(person).toMatchObject({ consentAt: expect.any(Date) as Date, consentVersion: "2026-12" });
    expect(auditLines()).toContainEqual(expect.objectContaining({ event: "CONSENT_GIVEN", actorId: "u1", version: "2026-12" }));
    const { loginToken } = await jsonOf(res);
    expect(await login({ token: loginToken, password: NEW_PASSWORD })).toMatchObject({ id: "u1" });
  });

  it("stores the English consent, but never replaces an earlier one", async () => {
    Object.assign(person, { consentAt: null, consentVersion: null });
    expect((await redeem(await sentToken(), NEW_PASSWORD, "2026-12-en")).status).toBe(200);
    expect(person.consentVersion).toBe("2026-12-en");
    expect(auditLines()).toContainEqual(expect.objectContaining({ event: "CONSENT_GIVEN", version: "2026-12-en" }));

    expect((await redeem(await sentToken(), NEW_PASSWORD, "2026-12")).status).toBe(200);
    expect(person.consentVersion).toBe("2026-12-en");
  });

  it("a volunteer can't get or use one", async () => {
    const token = await sentToken();
    person.role = "VOLUNTEER";
    expect((await lookup(token)).status).toBe(404);
    expect((await redeem(token)).status).toBe(404);
    expect(person.password).toBe(PERSON.password);
    sendEmail.mockClear();
    const res = await send();
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "noPasswordLogin" });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("limits guessing per IP", async () => {
    for (let i = 0; i < 20; i++) expect((await redeem("f".repeat(64))).status).toBe(404);
    expect((await redeem(await sentToken())).status).toBe(429);
  });
});
