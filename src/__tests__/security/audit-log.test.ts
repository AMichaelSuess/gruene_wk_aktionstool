/**
 * Security tests: audit log
 *
 * Exports of personal data and changes to accounts leave a log line
 * (who, what, when) – without containing personal data or passwords
 * themselves.
 */
import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from "vitest";
import { mockAuth, EXPERT_TEAM_A, ADMIN_SESSION, createJsonRequest } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  signup: mockModel("signup", "findMany"),
  user: mockModel("user", "update", "deleteMany", "findUnique"),
  loginToken: mockModel("loginToken", "deleteMany"),
  $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>): Promise<unknown> => run(mockPrisma)),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/excel", () => ({
  createSignupsExcel: vi.fn(async () => new ArrayBuffer(0)),
  createSignupsTxt: vi.fn(() => ""),
}));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "$2a$12$hash") } }));

let infoSpy: MockInstance<typeof console.info>;

function auditLines(): Record<string, unknown>[] {
  return infoSpy.mock.calls
    .map((c: unknown[]) => String(c[0]))
    .filter((l: string) => l.includes('"audit":true'))
    .map((l: string) => JSON.parse(l) as Record<string, unknown>);
}

beforeEach(() => {
  vi.clearAllMocks();
  infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  infoSpy.mockRestore();
});

describe("audit log", () => {
  it("export of signups → one line with the count, without email addresses or names", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.signup.findMany.mockResolvedValue([
      {
        firstName: "Max",
        lastName: "Muster",
        email: "max@test.de",
        phone: "0171234",
        signalName: null,
        action: {
          title: "T",
          date: new Date("2099-01-01"),
          address: "A",
          startTime: "10:00",
          endTime: "12:00",
          contactName: "Lara",
        },
      },
    ]);

    const { GET } = await import("@/app/api/signups/export/route");
    await GET(new NextRequest("http://localhost:3000/api/signups/export?format=xlsx&actionId=action-1"));

    const lines = auditLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      event: "EXPORT_SIGNUPS",
      actorId: EXPERT_TEAM_A.user.id,
      format: "xlsx",
      actionId: "action-1",
      count: 1,
    });
    const raw = JSON.stringify(lines[0]);
    expect(raw).not.toContain("max@test.de");
    expect(raw).not.toContain("Muster");
  });

  it("account change → field names and new role, but never name or email", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ email: "old@test.de", role: "EXPERT", active: true })
      .mockResolvedValueOnce(null); // nobody else has the new address
    mockPrisma.user.update.mockResolvedValue({
      id: "user-9",
      firstName: "Neuer",
      lastName: "Name",
      email: "new@test.de",
      password: "$2a$12$hash",
      role: "ADMIN",
      teams: [],
    });

    const { PUT } = await import("@/app/api/users/[id]/route");
    await PUT(
      createJsonRequest("/api/users/user-9", {
        firstName: "Neuer",
        lastName: "Name",
        email: "new@test.de",
        role: "ADMIN",
      }, "PUT"),
      { params: Promise.resolve({ id: "user-9" }) }
    );

    const lines = auditLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ event: "USER_UPDATED", userId: "user-9", role: "ADMIN" });
    expect(lines[0].fields).toEqual(expect.arrayContaining(["firstName", "lastName", "email", "role"]));
    const raw = JSON.stringify(lines[0]);
    expect(raw).not.toContain("$2a$12$hash");
    expect(raw).not.toContain("new@test.de");
    expect(raw).not.toContain("Neuer Name");
  });

  it("deleting an account → line USER_DELETED", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue({ id: "user-9", _count: { actions: 0 } });
    mockPrisma.user.deleteMany.mockResolvedValue({ count: 1 });

    const { DELETE } = await import("@/app/api/users/[id]/route");
    await DELETE(new NextRequest("http://localhost:3000/api/users/user-9", { method: "DELETE" }), {
      params: Promise.resolve({ id: "user-9" }),
    });

    expect(auditLines()).toEqual([
      expect.objectContaining({ event: "USER_DELETED", userId: "user-9", actorId: ADMIN_SESSION.user.id }),
    ]);
  });
});
