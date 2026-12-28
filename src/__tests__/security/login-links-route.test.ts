/**
 * Security tests: requesting a login link and looking one up
 *
 * The answer never reveals whether an address has an account, neither by its
 * content nor by waiting for the database or the mail server.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { Role } from "@prisma/client";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { createRequest } from "./helpers";
import { jsonOf } from "../response";
import { CONSENTED, fakeCookies, fakeLoginTokens, newToken } from "./login-fakes";

const tokens = fakeLoginTokens();
const mockPrisma = {
  user: mockModel("user", "findUnique", "create"),
  loginToken: tokens.model,
  signup: mockModel("signup", "findFirst"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));
const browser = fakeCookies();
vi.mock("next/headers", () => ({ cookies: () => browser.cookies() }));

const EXPERT = {
  id: "u1",
  email: "expert@example.org",
  role: "EXPERT",
  active: true,
  ...CONSENTED,
} satisfies MockRow<"user">;
const VOLUNTEER = { ...EXPERT, id: "u4", email: "volunteer@example.org", role: "VOLUNTEER" } satisfies MockRow<"user">;
let users: MockRow<"user">[];
let info: MockInstance<typeof console.info>;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_URL", "https://actions.example.org");
  tokens.reset();
  users = [
    EXPERT,
    { ...EXPERT, id: "u2", email: "inactive@example.org", active: false },
    { ...EXPERT, id: "u3", email: "unknown-role@example.org", role: "UNKNOWN" as string as Role },
    VOLUNTEER,
  ];
  mockPrisma.user.findUnique.mockImplementation(async ({ where }) => users.find((u) => u.email === where.email) ?? null);
  sendEmail.mockResolvedValue(true);
  info = vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  info.mockRestore();
});

function request(path: string, body: string, ip: string) {
  return createRequest(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body,
  });
}

let lastIp = 0;
async function ask(email: string, ip = `10.9.0.${++lastIp}`) {
  const { POST } = await import("@/app/api/login-links/route");
  return POST(request("/api/login-links", JSON.stringify({ email }), ip));
}

const auditEvents = () =>
  info.mock.calls
    .map((call: unknown[]) => String(call[0]))
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line) as Record<string, unknown>);

describe("requesting a link", () => {
  it("an active expert gets an email with a working link, the token in the fragment", async () => {
    await ask(" Expert@Example.org ");
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(1));
    const mail = sendEmail.mock.calls[0][0];
    expect(mail).toMatchObject({ to: "expert@example.org", type: "LOGIN_LINK" });
    expect(mail.html).toMatch(/https:\/\/actions\.example\.org\/de\/login\/confirm#token=[0-9a-f]{64}"/);
    await vi.waitFor(() =>
      expect(auditEvents()).toContainEqual(expect.objectContaining({ event: "LOGIN_LINK_SENT", userId: "u1", sent: true }))
    );
    // No link and no address in the log
    expect(JSON.stringify(info.mock.calls)).not.toMatch(/token=|expert@example\.org/);
  });

  it.each([
    ["inactive@example.org", "inactive", "u2"],
    ["unknown-role@example.org", "role", "u3"],
  ])("%s gets none; the log says why, without the address", async (email, reason, userId) => {
    vi.stubEnv("NODE_ENV", "production");
    await ask(email);
    await vi.waitFor(() => expect(auditEvents()).toHaveLength(1));
    const [event] = auditEvents();
    expect(event).toMatchObject({ event: "LOGIN_LINK_REFUSED", reason, emailHash: expect.stringMatching(/^[0-9a-f]{16}$/) as string });
    expect(event.userId).toBe(userId);
    expect(JSON.stringify(info.mock.calls)).not.toContain(email);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(tokens.rows()).toEqual([]);
  });

  it.each([
    [VOLUNTEER.email, { userId: "u4" }],
    ["nobody@example.org", { newAddress: true, emailHash: expect.stringMatching(/^[0-9a-f]{16}$/) as string }],
  ])("%s gets a link too, and requesting it creates no account", async (email, who) => {
    vi.stubEnv("NODE_ENV", "production");
    await ask(email);
    await vi.waitFor(() =>
      expect(auditEvents()).toContainEqual(expect.objectContaining({ event: "LOGIN_LINK_SENT", sent: true, ...who }))
    );
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0]).toMatchObject({ to: email, type: "LOGIN_LINK" });
    expect(tokens.rows()).toMatchObject([{ email }]);
    expect(JSON.stringify(info.mock.calls)).not.toContain(email);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("the answer is the same for known, unknown and inactive addresses", async () => {
    const answers = [];
    for (const email of [
      "expert@example.org",
      "volunteer@example.org",
      "nobody@example.org",
      "inactive@example.org",
      "unknown-role@example.org",
    ]) {
      const res = await ask(email);
      answers.push({ status: res.status, headers: [...res.headers], body: await res.text() });
    }
    for (const answer of answers) expect(answer).toEqual(answers[0]);
    expect(answers[0].body).toBe('{"step":"checkEmail"}');
  });

  it("nothing is looked up before the response", async () => {
    const { after } = await import("next/server");
    vi.mocked(after).mockImplementationOnce(() => {});
    const res = await ask(EXPERT.email);
    expect(res.status).toBe(200);
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("at most 3 emails per address in 15 minutes, with an unchanged answer", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 5; i++) {
      const res = await ask(EXPERT.email);
      expect(await res.text()).toBe('{"step":"checkEmail"}');
    }
    await vi.waitFor(() => expect(auditEvents().filter((e) => e.event === "LOGIN_LINK_LIMITED")).toHaveLength(2));
    expect(sendEmail).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(15 * 60 * 1000 + 1);
    await ask(EXPERT.email);
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(4));
  });

  const limited = () => auditEvents().filter((e) => e.event === "LOGIN_LINK_LIMITED");

  it("an address without an account: at most 5 emails a day, with an unchanged answer", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 7; i++) {
      // From different IPs and spelled differently
      expect(await (await ask(i % 2 ? "Stranger@example.org" : "stranger@example.org")).text()).toBe('{"step":"checkEmail"}');
      vi.advanceTimersByTime(60 * 60 * 1000);
    }
    await vi.waitFor(() => expect(limited()).toHaveLength(2));
    expect(limited()[0]).toMatchObject({ newAddress: true, limit: "address" });
    expect(sendEmail).toHaveBeenCalledTimes(5);

    vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    await ask("stranger@example.org");
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(6));
  });

  it("all addresses without an account together: 100 emails an hour; people with an account still get theirs", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 103; i++) await ask(`stranger${i}@example.org`);
    await vi.waitFor(() => expect(limited()).toHaveLength(3));
    expect(limited()[0]).toMatchObject({ newAddress: true, limit: "allNewAddresses" });
    expect(sendEmail).toHaveBeenCalledTimes(100);

    await ask(EXPERT.email);
    await ask(VOLUNTEER.email);
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(102));

    vi.advanceTimersByTime(60 * 60 * 1000 + 1);
    // Refused by the shared limit before, so this doesn't count against the address
    await ask("stranger102@example.org");
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(103));
  });

  it("at most 20 requests per IP in 15 minutes", async () => {
    for (let i = 0; i < 20; i++) expect((await ask(`person${i}@example.org`, "10.8.0.1")).status).toBe(200);
    expect((await ask(EXPERT.email, "10.8.0.1")).status).toBe(429);
    expect((await ask(EXPERT.email, "10.8.0.2")).status).toBe(200);
  });

  it("rejects invalid addresses, invalid JSON and large bodies", async () => {
    const { POST } = await import("@/app/api/login-links/route");
    expect((await ask("not-an-address")).status).toBe(400);
    expect((await POST(request("/api/login-links", "{", "10.7.0.1"))).status).toBe(400);
    expect((await POST(request("/api/login-links", `"${"x".repeat(2000)}"`, "10.7.0.2"))).status).toBe(413);
  });

  it("a failed email doesn't change the answer and is logged", async () => {
    sendEmail.mockResolvedValue(false);
    expect((await ask(EXPERT.email)).status).toBe(200);
    await vi.waitFor(() =>
      expect(auditEvents()).toContainEqual(expect.objectContaining({ event: "LOGIN_LINK_SENT", sent: false }))
    );
  });

  it.each([
    ["development", true],
    ["production", false],
  ])("NODE_ENV=%s → link on the console: %s, even without a mail server", async (env, printed) => {
    vi.stubEnv("NODE_ENV", env);
    vi.stubEnv("SMTP_HOST", "");
    await ask(EXPERT.email);
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalled());
    expect(JSON.stringify(info.mock.calls).includes("#token=")).toBe(printed);
  });
});

describe("looking up a link", () => {
  const DETAILS = { firstName: "Nora", lastName: "Neu", phone: "0170 1", signalName: null };

  async function lookup(token: unknown, ip = "10.6.0.1") {
    const { POST } = await import("@/app/api/login-links/lookup/route");
    return POST(request("/api/login-links/lookup", JSON.stringify({ token }), ip));
  }

  it("names the address and what is needed, and changes nothing", async () => {
    const token = await newToken(EXPERT.email);
    const before = structuredClone(tokens.rows());
    for (let i = 0; i < 3; i++) {
      const res = await lookup(token);
      expect(res.status).toBe(200);
      expect(await jsonOf(res)).toEqual({ email: EXPERT.email, needs: "password", needsConsent: false, details: null });
    }
    expect(tokens.rows()).toEqual(before);
    expect(tokens.model.updateMany).not.toHaveBeenCalled();
    expect(tokens.model.deleteMany).not.toHaveBeenCalled();
  });

  it.each<[string, Record<string, unknown>]>([
    [VOLUNTEER.email, { needs: "link", needsConsent: false }],
    ["demoted@example.org", { needs: "link", needsConsent: true }],
    ["asked-later@example.org", { needs: "password", needsConsent: true }],
    ["nobody@example.org", { needs: "newAccount", needsConsent: true, details: DETAILS }],
  ])("%s → %o, and no account is created", async (email, answer) => {
    // Only "Konto anlegen" needs the details of the signup
    mockPrisma.signup.findFirst.mockResolvedValue(DETAILS);
    users.push(
      { ...VOLUNTEER, email: "demoted@example.org", consentAt: null },
      { ...EXPERT, email: "asked-later@example.org", consentAt: null }
    );
    expect(await jsonOf(await lookup(await newToken(email)))).toEqual({ email, details: null, ...answer });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it.each(["inactive@example.org", "unknown-role@example.org"])(
    "a token for %s answers like an unknown token",
    async (email) => {
      const res = await lookup(await newToken(email));
      const unknown = await lookup("f".repeat(64));
      expect(res.status).toBe(404);
      expect(unknown.status).toBe(404);
      expect(await res.text()).toBe(await unknown.text());
    }
  );

  it("rejects an expired token and a missing one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const token = await newToken(EXPERT.email);
    vi.advanceTimersByTime(15 * 60 * 1000);
    expect((await lookup(token)).status).toBe(404);
    expect((await lookup(undefined)).status).toBe(400);
  });

  it("limits only links that don't work, per IP", async () => {
    const token = await newToken(EXPERT.email);
    for (let i = 0; i < 30; i++) expect((await lookup(token, "10.6.0.2")).status).toBe(200);
    for (let i = 0; i < 20; i++) expect((await lookup("f".repeat(64), "10.6.0.2")).status).toBe(404);
    expect((await lookup(token, "10.6.0.2")).status).toBe(429);
    expect((await lookup(token, "10.6.0.3")).status).toBe(200);
  });
});
