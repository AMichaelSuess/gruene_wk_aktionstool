/**
 * Security tests: an admin changes the login of someone else
 *
 * A new email address ends all sessions and is announced by email. Passwords:
 * password-link.test.ts. After the emergency script set one, the person must
 * replace it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { ADMIN_SESSION, EXPERT_TEAM_A, createJsonRequest, mockAuth } from "./helpers";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { field } from "../fields";
import { jsonOf } from "../response";
import { pageRedirect } from "@/lib/roles";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "$2b$12$hash"), compare: vi.fn(async () => true) } }));

const mockPrisma = { user: mockModel("user", "findUnique", "update") } satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const PASSWORD = "generated-password-1";
const PERSON = {
  id: "user-1",
  firstName: "Erna",
  lastName: "<Beispiel>",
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
  // Nobody else has the new address
  mockPrisma.user.findUnique.mockImplementation(async ({ where }) => (where.id ? person : null));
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

describe("email address changed by an admin", () => {
  it("inactive accounts get no email", async () => {
    await put({ email: "new@example.org" }, { ...PERSON, active: false });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("ends all sessions; the old address is told, without the new one", async () => {
    const { data } = await put({ email: "New@Example.org" });
    expect(data).toMatchObject({ email: "new@example.org", sessionVersion: { increment: 1 } });
    expect(data).not.toHaveProperty(mustChange);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const mail = sendEmail.mock.calls[0][0];
    expect(mail).toMatchObject({ to: "old@example.org", type: "ACCOUNT_NOTICE" });
    expect(mail.html).toContain("Hallo Erna,");
    expect(JSON.stringify(mail).toLowerCase()).not.toContain("new@example.org");
  });

  it("an address that already has an account is refused", async () => {
    mockPrisma.user.findUnique.mockImplementation(async ({ where }) => (where.id ? PERSON : { id: "user-2" }));
    const { PUT } = await import("@/app/api/users/[id]/route");
    const res = await PUT(createJsonRequest("/api/users/x", { email: "taken@example.org" }, "PUT"), {
      params: Promise.resolve({ id: PERSON.id }),
    });
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "emailTaken" });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("the same address (the form always sends it) or other fields end no session", async () => {
    const { data } = await put({ firstName: "Neuer", lastName: "Name", email: " Old@example.org ", role: "EXPERT", active: true });
    expect(data).not.toHaveProperty(version);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("a person that doesn't exist → 404", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const { PUT } = await import("@/app/api/users/[id]/route");
    const res = await PUT(createJsonRequest("/api/users/x", { firstName: "Neu" }, "PUT"), {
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
