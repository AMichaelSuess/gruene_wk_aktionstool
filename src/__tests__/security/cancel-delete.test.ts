/**
 * Cancelling, reactivating and permanently deleting an action are separate endpoints:
 *
 * - POST /api/actions/[id]/cancel: status CANCELLED, cancellation email to
 *   everyone signed up. Allowed for anyone with access to the action (team or creator).
 * - POST /api/actions/[id]/reactivate: a cancelled action takes place after all,
 *   everyone signed up gets an email. Same access, only before it starts.
 * - DELETE /api/actions/[id]: deletes without emails. Admins only – an expert
 *   may not delete even their own action this way.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "./helpers";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "findUnique", "update", "updateMany", "delete"),
  user: mockModel("user", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const sendEmail = vi.fn();
vi.mock("@/lib/email", () => ({ sendEmail }));
vi.mock("@/lib/email-templates", () => ({
  cancellationEmail: vi.fn((_locale: unknown, _chapter: unknown, firstName: string) => ({ subject: "Abgesagt", html: `Hallo ${firstName},` })),
  reactivationEmail: vi.fn((_locale: unknown, _chapter: unknown, firstName: string, _action: unknown, token: string) => ({ subject: "Findet statt", html: `${firstName} ${token}` })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
}));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));

const params = (id: string) => ({ params: Promise.resolve({ id }) });

const OWN_ACTION = {
  id: "own",
  title: "Infostand",
  date: new Date("2099-01-01"),
  startTime: "10:00",
  endTime: "12:00",
  address: "Markt 1",
  contactName: "Anna",
  contactEmail: "anna@test.de",
  contactPhone: "0170 1234567",
  createdById: "expert-a",
  teams: [{ teamId: "team-a" }],
  signups: [
    { firstName: "Mia", email: "one@test.de" },
    { firstName: "Ole", email: "two@test.de" },
  ],
} satisfies MockRow<"action">;

const FOREIGN_ACTION = { ...OWN_ACTION, id: "foreign", createdById: "expert-b", teams: [{ teamId: "team-b" }] } satisfies MockRow<"action">;

async function cancelAction(id: string) {
  const { POST } = await import("@/app/api/actions/[id]/cancel/route");
  return POST(createRequest(`/api/actions/${id}/cancel`, { method: "POST" }), params(id));
}

async function reactivateAction(id: string) {
  const { POST } = await import("@/app/api/actions/[id]/reactivate/route");
  return POST(createRequest(`/api/actions/${id}/reactivate`, { method: "POST" }), params(id));
}

async function deleteAction(id: string) {
  const { DELETE } = await import("@/app/api/actions/[id]/route");
  return DELETE(createRequest(`/api/actions/${id}`, { method: "DELETE" }), params(id));
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.findMany.mockResolvedValue([]);
  mockPrisma.action.updateMany.mockResolvedValue({ count: 1 });
});

describe("POST /api/actions/[id]/cancel", () => {
  it("without login → 401, nothing changed", async () => {
    await mockAuth(null);
    expect((await cancelAction("own")).status).toBe(401);
    expect(mockPrisma.action.updateMany).not.toHaveBeenCalled();
  });

  it("expert cancels an action of their own team: status CANCELLED, email to everyone signed up", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(OWN_ACTION);

    expect((await cancelAction("own")).status).toBe(200);
    expect(mockPrisma.action.updateMany).toHaveBeenCalledWith({ where: { id: "own", status: { not: "CANCELLED" } }, data: { status: "CANCELLED" } });
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
    expect(sendEmail).toHaveBeenCalledTimes(2);
    // Everyone with their own name, never someone else's
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "one@test.de", type: "CANCELLATION", html: "Hallo Mia," }));
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "two@test.de", type: "CANCELLATION", html: "Hallo Ole," }));
  });

  it("already cancelled → 200, but no second email", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue({ ...OWN_ACTION, status: "CANCELLED" });
    mockPrisma.action.updateMany.mockResolvedValue({ count: 0 });

    expect((await cancelAction("own")).status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("expert of another team → 403, nothing changed, no email", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(FOREIGN_ACTION);

    expect((await cancelAction("foreign")).status).toBe(403);
    expect(mockPrisma.action.updateMany).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("unknown action → 404", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(null);
    expect((await cancelAction("does-not-exist")).status).toBe(404);
  });
});

describe("POST /api/actions/[id]/reactivate", () => {
  const CANCELLED_ACTION = {
    ...OWN_ACTION,
    status: "CANCELLED",
    signups: [
      { firstName: "Mia", email: "one@test.de", cancelToken: "token-mia" },
      { firstName: "Ole", email: "two@test.de", cancelToken: "token-ole" },
    ],
  } satisfies MockRow<"action">;

  it("expert brings back an action of their own team: status ACTIVE, email to everyone signed up", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(CANCELLED_ACTION);

    expect((await reactivateAction("own")).status).toBe(200);
    expect(mockPrisma.action.updateMany).toHaveBeenCalledWith({ where: { id: "own", status: "CANCELLED" }, data: { status: "ACTIVE" } });
    expect(sendEmail).toHaveBeenCalledTimes(2);
    // Everyone with their own name and link to withdraw
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "one@test.de", type: "CHANGE", html: "Mia token-mia" }));
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "two@test.de", type: "CHANGE", html: "Ole token-ole" }));
  });

  it("not cancelled (any more) → 200, but no email", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue({ ...OWN_ACTION, status: "ACTIVE" });
    mockPrisma.action.updateMany.mockResolvedValue({ count: 0 });

    expect((await reactivateAction("own")).status).toBe(200);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("already started → 409, nothing changed, no email", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue({ ...CANCELLED_ACTION, date: new Date("2020-01-01") });

    expect((await reactivateAction("own")).status).toBe(409);
    expect(mockPrisma.action.updateMany).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("expert of another team → 403, nothing changed, no email", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue({ ...FOREIGN_ACTION, status: "CANCELLED" });

    expect((await reactivateAction("foreign")).status).toBe(403);
    expect(mockPrisma.action.updateMany).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("without login → 401, unknown action → 404", async () => {
    await mockAuth(null);
    expect((await reactivateAction("own")).status).toBe(401);
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(null);
    expect((await reactivateAction("does-not-exist")).status).toBe(404);
  });
});

describe("DELETE /api/actions/[id]", () => {
  it("admin deletes permanently, without emails", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(OWN_ACTION);

    expect((await deleteAction("own")).status).toBe(200);
    expect(mockPrisma.action.delete).toHaveBeenCalledWith({ where: { id: "own" } });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("expert may not delete even their own action → 403", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(OWN_ACTION);

    expect((await deleteAction("own")).status).toBe(403);
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });

  it("without login → 401", async () => {
    await mockAuth(null);
    expect((await deleteAction("own")).status).toBe(401);
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
  });

  it("unknown action → 404", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(null);
    expect((await deleteAction("does-not-exist")).status).toBe(404);
  });
});
