/**
 * Security tests: an admin changes the login of someone else
 *
 * A new email address ends all sessions and is announced by email. Passwords:
 * password-link.test.ts. After the emergency script set one, the person must
 * replace it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_SESSION, EXPERT_TEAM_A, createJsonRequest, mockAuth } from "./helpers";
import { fakePeople, type Person } from "../people";
import type { MockClient } from "../prisma-mock";
import { jsonOf } from "../response";
import { pageRedirect } from "@/lib/roles";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const sendEmail = vi.fn<(mail: { to: string; subject: string; html: string; type: string }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "$2b$12$hash"), compare: vi.fn(async () => true) } }));

const people = fakePeople();
const mockPrisma = people.withModels({}) satisfies MockClient;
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
  sessionVersion: 1,
  mustChangePassword: false,
} satisfies Person;

beforeEach(async () => {
  vi.clearAllMocks();
  people.reset([PERSON]);
  await mockAuth(ADMIN_SESSION);
  sendEmail.mockResolvedValue(true);
});

async function put(body: Record<string, unknown>, id = PERSON.id) {
  const { PUT } = await import("@/app/api/users/[id]/route");
  const res = await PUT(createJsonRequest("/api/users/x", body, "PUT"), { params: Promise.resolve({ id }) });
  await vi.waitFor(() => Promise.resolve());
  return res;
}
const stored = () => people.get(PERSON.id)!;

describe("email address changed by an admin", () => {
  it("inactive accounts get no email", async () => {
    people.change(PERSON.id, { active: false });
    expect((await put({ email: "new@example.org" })).status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("ends all sessions; the old address is told, without the new one", async () => {
    await put({ email: "New@Example.org" });
    expect(stored()).toMatchObject({ email: "new@example.org", sessionVersion: 2, mustChangePassword: false });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const mail = sendEmail.mock.calls[0][0];
    expect(mail).toMatchObject({ to: "old@example.org", type: "ACCOUNT_NOTICE" });
    expect(mail.html).toContain("Hallo Erna,");
    expect(JSON.stringify(mail).toLowerCase()).not.toContain("new@example.org");
  });

  it("an address that already has an account is refused", async () => {
    people.set([PERSON, { ...PERSON, id: "user-2", email: "taken@example.org" }]);
    const res = await put({ email: "taken@example.org" });
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "emailTaken" });
    expect(stored()).toMatchObject(PERSON);
  });

  it("the same address (the form always sends it) or other fields end no session", async () => {
    await put({ firstName: "Neuer", lastName: "Name", email: " Old@example.org ", role: "EXPERT", active: true });
    expect(stored()).toMatchObject({ firstName: "Neuer", sessionVersion: 1 });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("a person that doesn't exist → 404", async () => {
    expect((await put({ firstName: "Neu" }, "x")).status).toBe(404);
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
    people.set([{ ...PERSON, id: EXPERT_TEAM_A.user.id, mustChangePassword: true }]);
    const { PUT } = await import("@/app/api/me/password/route");
    const res = await PUT(
      createJsonRequest("/api/me/password", { currentPassword: PASSWORD, newPassword: "my-own-password-1" }, "PUT")
    );
    expect(res.status).toBe(200);
    expect(people.get(EXPERT_TEAM_A.user.id)).toMatchObject({ mustChangePassword: false, sessionVersion: 2 });
  });
});
