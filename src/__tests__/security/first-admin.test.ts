/**
 * Security tests: the first admin, from ADMIN_EMAIL. The variable gives the most powerful
 * role there is, so it must stop working as soon as an admin has a password.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FIRST_CHAPTER_ID } from "@/lib/first-chapter";
import { fakePeople, type Person } from "../people";
import { mockModel, type MockClient } from "../prisma-mock";

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => true) }));
const people = fakePeople();
const mockPrisma = people.withModels({ passwordToken: mockModel("passwordToken", "deleteMany", "create") }) satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
// After the mocks it uses
const { inviteFirstAdmin } = await import("@/lib/first-admin");
const { asMember, findAccount } = await import("@/lib/members");
const { sendEmail } = await import("@/lib/email");

const EMAIL = "ada@example.org";
const start = (address: string | undefined = EMAIL) => inviteFirstAdmin({ ADMIN_EMAIL: address });
const recipients = () => vi.mocked(sendEmail).mock.calls.map(([{ to }]) => to);

beforeEach(() => {
  vi.clearAllMocks();
  people.reset([]);
});

describe("a database without an admin", () => {
  it("creates a platform admin without a password and invites them", async () => {
    await start(" Ada@Example.org ");
    const account = await findAccount({ email: EMAIL });
    expect(account).toMatchObject({ platformAdmin: true, mustChangePassword: true, memberships: [{ chapterId: FIRST_CHAPTER_ID, role: "ADMIN" }] });
    expect(account?.password ?? null).toBeNull();
    expect(asMember(account, FIRST_CHAPTER_ID)?.role).toBe("ADMIN");
    expect(recipients()).toEqual([EMAIL]);
  });

  it.each([undefined, "", "no-address"])("does nothing with the address %j", async (address) => {
    await inviteFirstAdmin({ ADMIN_EMAIL: address });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("the next start sends the invitation again, to the same account", async () => {
    await start();
    await start();
    expect(mockPrisma.user.create).toHaveBeenCalledTimes(1);
    expect(recipients()).toEqual([EMAIL, EMAIL]);
  });

  it("a corrected address takes the invitation over, and the wrong one loses it", async () => {
    await start("typo@example.org");
    const before = await findAccount({ email: "typo@example.org" });
    await start();
    const after = await findAccount({ email: EMAIL });
    expect(after?.id).toBe(before?.id);
    expect(after?.sessionVersion).not.toBe(before?.sessionVersion);
    expect(await findAccount({ email: "typo@example.org" })).toBeNull();
  });
});

describe("a database with accounts", () => {
  const ADMIN = { id: "u1", firstName: "Eva", email: "eva@example.org", role: "ADMIN", password: "hash", platformAdmin: false } satisfies Person;

  it.each([
    ["an admin", ADMIN],
    ["a platform admin without a membership", { ...ADMIN, role: undefined, platformAdmin: true }],
    ["an inactive admin", { ...ADMIN, active: false }],
  ])("with %s who has a password, nothing happens", async (_, account) => {
    people.set([account]);
    await start();
    await start(ADMIN.email);
    expect(await findAccount({ email: EMAIL })).toBeNull();
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("never turns an existing account into an admin", async () => {
    people.set([{ id: "u2", firstName: "Vera", email: EMAIL, role: "VOLUNTEER", password: null, platformAdmin: false }]);
    await start();
    expect((await findAccount({ email: EMAIL }))?.platformAdmin).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
