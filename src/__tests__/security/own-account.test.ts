/**
 * Security tests: own account ("Mein Konto")
 *
 * Change password (PUT /api/me/password): only with a session and the correct
 * current password; the new password must meet the password rules;
 * failed attempts are limited per user; the person is told by email.
 * Change name and contact details (PATCH /api/me): only these, nothing else.
 * Choose a language (PUT /api/me/language): saved in the account and a cookie.
 */
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import bcrypt from "bcryptjs";
import { mockAuth, createJsonRequest, EXPERT_TEAM_A, EXPERT_TEAM_B } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const sendEmail = vi.fn<(mail: { to: string; subject: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));

const mockPrisma = {
  user: mockModel("user", "findUnique", "update"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const CURRENT = "old-password-123";
const NEW = "new-password-456";
let hash: string;

beforeAll(async () => {
  hash = await bcrypt.hash(CURRENT, 4);
});

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.findUnique.mockImplementation(({ where }) =>
    Promise.resolve({
      id: where.id,
      firstName: "Erna",
      lastName: "Beispiel",
      email: "erna@example.org",
      role: "EXPERT",
      sessionVersion: 2,
      password: hash,
      active: true,
    })
  );
  sendEmail.mockResolvedValue(true);
  mockPrisma.user.update.mockResolvedValue({});
});

async function post(body: unknown) {
  const { PUT } = await import("@/app/api/me/password/route");
  return PUT(createJsonRequest("/api/me/password", body, "PUT"));
}

describe("change password", () => {
  it("rejects requests without a session", async () => {
    await mockAuth(null);
    const res = await post({ currentPassword: CURRENT, newPassword: NEW });
    expect(res.status).toBe(401);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("changes the password when the current password is correct", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const res = await post({ currentPassword: CURRENT, newPassword: NEW });
    expect(res.status).toBe(200);

    const args = mockPrisma.user.update.mock.calls[0][0];
    // Fails if an admin changed the account in the meantime
    expect(args.where).toEqual({ id: EXPERT_TEAM_A.user.id, sessionVersion: 2 });
    expect(await bcrypt.compare(NEW, args.data.password as string)).toBe(true);
  });

  it("ends all existing sessions with the password change (new sessionVersion)", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const res = await post({ currentPassword: CURRENT, newPassword: NEW });
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update.mock.calls[0][0].data.sessionVersion).toEqual({ increment: 1 });
  });

  it("tells the person by email, in case it wasn't them", async () => {
    await mockAuth(EXPERT_TEAM_A);
    await post({ currentPassword: CURRENT, newPassword: NEW });
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(1));
    const mail = sendEmail.mock.calls[0][0];
    expect(mail).toMatchObject({ to: "erna@example.org", type: "ACCOUNT_NOTICE" });
    expect(mail.subject).toContain("Dein Passwort wurde geändert");
  });

  it("a failed notice doesn't undo the change", async () => {
    await mockAuth(EXPERT_TEAM_A);
    vi.spyOn(console, "error").mockImplementation(() => {});
    sendEmail.mockRejectedValue(new Error("no mail server"));
    expect((await post({ currentPassword: CURRENT, newPassword: NEW })).status).toBe(200);
  });

  it("rejects a wrong current password", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const res = await post({ currentPassword: "wrong-wrong-wrong", newPassword: NEW });
    expect(res.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("rejects new passwords that are too short", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const res = await post({ currentPassword: CURRENT, newPassword: "short" });
    expect(res.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it.each([
    ["a volunteer", { role: "VOLUNTEER", password: null }],
    ["a volunteer with a leftover password", { role: "VOLUNTEER" }],
    ["an expert who has none yet", { password: null }],
  ] as const)("%s can't set one here", async (_, change) => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u", role: "EXPERT", active: true, password: hash, ...change });
    const res = await post({ currentPassword: CURRENT, newPassword: NEW });
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "noPasswordLogin" });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("locks after 5 wrong current passwords", async () => {
    await mockAuth(EXPERT_TEAM_B);
    for (let i = 0; i < 5; i++) {
      await post({ currentPassword: "wrong-wrong-wrong", newPassword: NEW });
    }
    const res = await post({ currentPassword: CURRENT, newPassword: NEW });
    expect(res.status).toBe(429);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});

describe("own account (PATCH /api/me)", () => {
  it("401 without a session", async () => {
    await mockAuth(null);
    const { PATCH } = await import("@/app/api/me/route");
    const res = await PATCH(createJsonRequest("/api/me", { firstName: "Neu", lastName: "" }, "PATCH"));
    expect(res.status).toBe(401);
  });

  async function patch(body: Record<string, unknown>) {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.user.update.mockResolvedValue({});
    const { PATCH } = await import("@/app/api/me/route");
    return PATCH(createJsonRequest("/api/me", body, "PATCH"));
  }

  it("changes only name and contact details, other fields are ignored", async () => {
    const res = await patch({
      firstName: "  Anna Maria ",
      lastName: "Beispiel",
      phone: "0170 1234567",
      signalName: "",
      name: "Someone Else",
      role: "ADMIN",
      email: "x@y.de",
    });
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: "expert-a" },
      data: {
        firstName: "Anna Maria",
        lastName: "Beispiel",
        phone: "0170 1234567",
        signalName: null,
      },
    });
  });

  it("last name, phone and Signal name may be empty", async () => {
    expect((await patch({ firstName: "Anna", lastName: "", phone: "", signalName: "" })).status).toBe(200);
    expect(mockPrisma.user.update.mock.calls[0][0].data).toEqual({
      firstName: "Anna",
      lastName: null,
      phone: null,
      signalName: null,
    });
  });

  it.each([{ firstName: "Max\nMuster" }, { firstName: "" }, { phone: "abc" }, { signalName: "no number" }])(
    "rejects %o",
    async (change) => {
      expect((await patch({ firstName: "Max", lastName: "Muster", ...change })).status).toBe(400);
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    }
  );

  it("the answer has both names and the full name", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const { GET } = await import("@/app/api/me/route");
    expect(await jsonOf(await GET())).toMatchObject({ name: "Erna Beispiel", firstName: "Erna", lastName: "Beispiel" });
  });
});

describe("the full name", () => {
  it.each([
    ["Ursula", "von der Leyen", "Ursula von der Leyen"],
    ["Admin", null, "Admin"],
    ["Admin", "", "Admin"],
  ])("%j, %j", async (firstName, lastName, name) => {
    const { fullName } = await import("@/lib/person-name");
    expect(fullName({ firstName, lastName })).toBe(name);
  });
});

describe("splitting a name", () => {
  it.each([
    ["Anna Maria Beispiel", "Anna Maria", "Beispiel"],
    [" Anna  Beispiel ", "Anna", "Beispiel"],
    ["Admin", "Admin", null],
    ["", "", null],
  ])("%j", async (name, firstName, lastName) => {
    const { splitName } = await import("@/lib/person-name");
    expect(splitName(name)).toEqual({ firstName, lastName });
  });
});

describe("choose a language", () => {
  async function choose(body: unknown) {
    const { PUT } = await import("@/app/api/me/language/route");
    return PUT(createJsonRequest("/api/me/language", body, "PUT"));
  }

  it("saves it in the own account and in a cookie for a year", async () => {
    vi.stubEnv("NEXTAUTH_URL", "https://actions.example.org");
    await mockAuth(EXPERT_TEAM_A);
    const res = await choose({ locale: "en", id: "someone-else", role: "ADMIN" });
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update.mock.calls).toEqual([[{ where: { id: EXPERT_TEAM_A.user.id }, data: { locale: "EN" } }]]);
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^language=en; Path=\/; /);
    for (const part of ["Max-Age=31536000", "Secure", "HttpOnly", "SameSite=lax"]) expect(cookie).toContain(part);
    vi.unstubAllEnvs();
  });

  it("only one of our languages, and only with a login", async () => {
    await mockAuth(EXPERT_TEAM_A);
    for (const locale of ["fr", "", null, undefined, "EN"]) expect((await choose({ locale })).status).toBe(400);
    await mockAuth(null);
    const res = await choose({ locale: "en" });
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});
