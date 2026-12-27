/**
 * Security tests: own account ("Mein Konto")
 *
 * Change password (PUT /api/me/password): only with a session and the correct
 * current password; the new password must meet the password rules;
 * failed attempts are limited per user; the person is told by email.
 * Change name (PATCH /api/me): only the own name, nothing else.
 */
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import bcrypt from "bcryptjs";
import { mockAuth, createJsonRequest, EXPERT_TEAM_A, EXPERT_TEAM_B } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";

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
    Promise.resolve({ id: where.id, name: "Erna Beispiel", email: "erna@example.org", password: hash, active: true })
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
    expect(args.where).toEqual({ id: EXPERT_TEAM_A.user.id });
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
    const res = await PATCH(createJsonRequest("/api/me", { name: "Neu" }, "PATCH"));
    expect(res.status).toBe(401);
  });

  it("changes only the own name, other fields are ignored", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.user.update.mockResolvedValue({});
    const { PATCH } = await import("@/app/api/me/route");
    const res = await PATCH(
      createJsonRequest("/api/me", { name: "  Neuer Name ", role: "ADMIN", email: "x@y.de" }, "PATCH")
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: "expert-a" },
      data: { name: "Neuer Name" },
    });
  });

  it("rejects names with a line break", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const { PATCH } = await import("@/app/api/me/route");
    const res = await PATCH(createJsonRequest("/api/me", { name: "Max\nMuster" }, "PATCH"));
    expect(res.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});
