/**
 * Security tests: the public signup reveals no existing signups
 *
 * Taking part in campaign actions is a political opinion (Art. 9 GDPR).
 * Whoever enters someone else's email address must not be able to tell from
 * the response whether that person is already signed up for an action.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

const mockPrisma = {
  action: mockModel("action", "findUnique"),
  signup: mockModel("signup", "create", "findUnique"),
  user: mockModel("user", "findMany", "findUnique"),
} satisfies MockClient;

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const ACTION = {
  title: "Infotisch",
  date: new Date("2099-12-01"),
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1",
  contactName: "Lara Test",
  contactEmail: "lara@test.de",
  contactPhone: "030123456",
  maxParticipants: null,
  status: "ACTIVE",
  _count: { signups: 0 },
} satisfies MockRow<"action">;

function signup(actionIds: string[], ip: string) {
  return new NextRequest("http://localhost:3000/api/signups", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({
      actionIds,
      firstName: "Max",
      lastName: "Muster",
      email: "target@example.org",
      phone: "030123456",
      privacy: true,
    }),
  });
}

const uniqueError = () => new Error("Unique constraint failed on the fields: (`aktionId`,`email`)");

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  mockPrisma.user.findMany.mockResolvedValue([]);
  mockPrisma.action.findUnique.mockImplementation(({ where }) =>
    Promise.resolve({ id: where.id, ...ACTION })
  );
});

describe("public signup: no information about existing signups", () => {
  it("a duplicate signup returns the same response as a new signup", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.signup.create.mockResolvedValueOnce({});
    const fresh = await POST(signup(["action-1"], "10.0.0.1"));

    mockPrisma.signup.create.mockRejectedValueOnce(uniqueError());
    mockPrisma.signup.findUnique.mockResolvedValueOnce({ cancelToken: "old" });
    const duplicate = await POST(signup(["action-1"], "10.0.0.2"));

    expect(duplicate.status).toBe(fresh.status);
    expect(await jsonOf(duplicate)).toEqual(await jsonOf(fresh));
  });

  it("a signup that can't be saved is logged, without the person", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { POST } = await import("@/app/api/signups/route");
    mockPrisma.signup.create.mockRejectedValueOnce(new Error("Connection lost while saving target@example.org"));

    const res = await POST(signup(["action-1"], "10.0.0.9"));

    expect((await jsonOf(res)).results).toEqual([expect.objectContaining({ code: "signupFailed" })]);
    const [[line]] = error.mock.calls;
    expect(JSON.parse(String(line))).toMatchObject({ event: "SERVER_ERROR", route: "POST /api/signups (save)", actionId: "action-1" });
    expect(line).not.toMatch(/target@|Muster/);
    error.mockRestore();
  });

  it("only duplicate signups → no email", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");

    mockPrisma.signup.create.mockRejectedValueOnce(uniqueError());
    mockPrisma.signup.findUnique.mockResolvedValueOnce({ cancelToken: "old" });
    await POST(signup(["action-1"], "10.0.0.3"));

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("new + existing signup → one email with both actions and the existing unsubscribe token", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");
    const { signupConfirmationEmail } = await import("@/lib/email-templates");

    mockPrisma.signup.create
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(uniqueError());
    mockPrisma.signup.findUnique.mockResolvedValueOnce({ cancelToken: "old" });

    const res = await POST(signup(["action-new", "action-old"], "10.0.0.4"));
    const body = await jsonOf(res);

    expect(body.results).toEqual([
      { actionId: "action-new", success: true },
      { actionId: "action-old", success: true },
    ]);
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(1));
    const [, , , , actions, tokens] = vi.mocked(signupConfirmationEmail).mock.calls[0];
    expect(actions).toHaveLength(2);
    expect(tokens?.[1]).toBe("old");
  });

  it("the response does not wait for the email to be sent (response time reveals nothing)", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");
    const { after } = await import("next/server");

    // A mail server that never answers: the response must come anyway
    vi.mocked(sendEmail).mockReturnValueOnce(new Promise(() => {}));
    mockPrisma.signup.create.mockResolvedValueOnce({});

    const res = await POST(signup(["action-1"], "10.0.0.5"));

    expect(res.status).toBe(200);
    expect(after).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(1));
  });

  it("sending runs via after(), not directly in the handler", async () => {
    const { readFileSync } = await import("fs");
    const source = readFileSync("src/app/api/signups/route.ts", "utf8");
    // It also looks up whether the address has an account
    expect(source).not.toMatch(/await sendConfirmation\(/);
    expect(source).toMatch(/after\(\(\) => sendConfirmation\(/);
    expect(source.match(/sendEmail\(/g)).toHaveLength(1);
  });
});

