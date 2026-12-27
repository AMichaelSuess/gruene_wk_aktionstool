/**
 * Security tests: an admin changes the login of someone else
 *
 * A password set by an admin must be replaced by the person. A new password or
 * email address ends all sessions and is announced by email.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { ADMIN_SESSION, EXPERT_TEAM_A, createJsonRequest, mockAuth } from "./helpers";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { field } from "../fields";
import { pageRedirect } from "@/lib/roles";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "$2b$12$hash"), compare: vi.fn(async () => true) } }));

const mockPrisma = { user: mockModel("user", "findUnique", "create", "update") } satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const PASSWORD = "generated-password-1";
const PERSON = {
  id: "user-1",
  name: "Erna <Beispiel>",
  email: "old@example.org",
  role: "EXPERT",
  active: true,
  password: "$2b$12$old",
  teams: [],
} satisfies MockRow<"user">;

beforeEach(async () => {
  vi.clearAllMocks();
  await mockAuth(ADMIN_SESSION);
  sendEmail.mockResolvedValue(true);
});

async function put(body: Record<string, unknown>, person: MockRow<"user"> = PERSON) {
  mockPrisma.user.findUnique.mockResolvedValue(person);
  mockPrisma.user.update.mockResolvedValue({ ...person, ...body, teams: [] });
  const { PUT } = await import("@/app/api/users/[id]/route");
  const res = await PUT(createJsonRequest("/api/users/x", body, "PUT"), {
    params: Promise.resolve({ id: person.id! }),
  });
  await vi.waitFor(() => Promise.resolve());
  return { status: res.status, data: mockPrisma.user.update.mock.calls[0]?.[0].data };
}

const mustChange = field<Prisma.UserUpdateInput>("mustChangePassword");
const version = field<Prisma.UserUpdateInput>("sessionVersion");

describe("password set by an admin", () => {
  it("must be changed, ends all sessions, and the person is told without the password", async () => {
    const { status, data } = await put({ password: PASSWORD });
    expect(status).toBe(200);
    expect(data).toMatchObject({ mustChangePassword: true, sessionVersion: { increment: 1 } });

    expect(sendEmail).toHaveBeenCalledTimes(1);
    const mail = sendEmail.mock.calls[0][0];
    expect(mail).toMatchObject({ to: PERSON.email, type: "ACCOUNT_NOTICE" });
    expect(JSON.stringify(mail)).not.toContain(PASSWORD);
    expect(mail.html).toContain("Erna &lt;Beispiel&gt;");
  });

  it("a new account must change it too", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({ ...PERSON, id: "new" });
    const { POST } = await import("@/app/api/users/route");
    const res = await POST(
      createJsonRequest("/api/users", { name: "Neu", email: "new@example.org", password: PASSWORD, role: "EXPERT" })
    );
    expect(res.status).toBe(201);
    expect(mockPrisma.user.create.mock.calls[0][0].data.mustChangePassword).toBe(true);
  });

  it("an admin's own password needs no further change", async () => {
    const { data } = await put({ password: PASSWORD }, { ...PERSON, id: ADMIN_SESSION.user.id, role: "ADMIN" });
    expect(data).toHaveProperty(version);
    expect(data).not.toHaveProperty(mustChange);
  });

  it("inactive accounts get no email", async () => {
    await put({ password: PASSWORD, email: "new@example.org" }, { ...PERSON, active: false });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("email address changed by an admin", () => {
  it("ends all sessions; the old address is told, without the new one", async () => {
    const { data } = await put({ email: "New@Example.org" });
    expect(data).toMatchObject({ email: "new@example.org", sessionVersion: { increment: 1 } });
    expect(data).not.toHaveProperty(mustChange);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const mail = sendEmail.mock.calls[0][0];
    expect(mail).toMatchObject({ to: "old@example.org", type: "ACCOUNT_NOTICE" });
    expect(JSON.stringify(mail).toLowerCase()).not.toContain("new@example.org");
  });

  it("the same address (the form always sends it) or other fields end no session", async () => {
    const { data } = await put({ name: "Neuer Name", email: " Old@example.org ", role: "EXPERT", active: true });
    expect(data).not.toHaveProperty(version);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("with a new password: old address about the address, new one about the password", async () => {
    await put({ email: "new@example.org", password: PASSWORD });
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(2));
    expect(sendEmail.mock.calls.map(([mail]) => mail.to)).toEqual(["old@example.org", "new@example.org"]);
    expect(mockPrisma.user.update.mock.calls[0][0].data.sessionVersion).toEqual({ increment: 1 });
  });

  it("a person that doesn't exist → 404", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const { PUT } = await import("@/app/api/users/[id]/route");
    const res = await PUT(createJsonRequest("/api/users/x", { name: "Neu" }, "PUT"), {
      params: Promise.resolve({ id: "x" }),
    });
    expect(res.status).toBe(404);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});

describe("while the password must be changed", () => {
  it.each([ADMIN_SESSION, EXPERT_TEAM_A])("$user.role: every internal page leads to the account page", ({ user }) => {
    const person = { ...user, mustChangePassword: true };
    for (const page of ["/manage", "/manage/actions", "/manage/users/x", "/manage/account/new-page"]) {
      expect(pageRedirect(person, page)).toBe("/manage/account");
    }
    expect(pageRedirect(person, "/manage/account")).toBeNull();
  });

  it("changing it clears the flag", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.user.findUnique.mockResolvedValue({ ...PERSON, mustChangePassword: true });
    mockPrisma.user.update.mockResolvedValue({});
    const { PUT } = await import("@/app/api/me/password/route");
    const res = await PUT(
      createJsonRequest("/api/me/password", { currentPassword: PASSWORD, newPassword: "my-own-password-1" }, "PUT")
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update.mock.calls[0][0].data).toMatchObject({
      mustChangePassword: false,
      sessionVersion: { increment: 1 },
    });
  });
});
