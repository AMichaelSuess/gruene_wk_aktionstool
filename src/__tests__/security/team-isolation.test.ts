/**
 * Security tests: team data isolation
 *
 * The MOST CRITICAL test: makes sure an EXPERT can only see and edit data
 * of actions of their teams (an action can belong to several teams) or
 * of actions they created themselves. Keeps personal data (names, emails,
 * phone numbers) from reaching unauthorized
 * team members.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, createJsonRequest, EXPERT_TEAM_A, EXPERT_WITHOUT_TEAM, ADMIN_SESSION } from "./helpers";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { jsonOf } from "../response";
import { field } from "../fields";
import type { Prisma } from "@prisma/client";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "updateMany", "delete", "count"),
  signup: mockModel("signup", "findMany", "create", "count", "deleteMany"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  district: mockModel("district", "findMany"),
} satisfies MockClient;

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
  cancellationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

vi.mock("@/lib/excel", () => ({
  createSignupsExcel: vi.fn(() => new ArrayBuffer(0)),
  createSignupsTxt: vi.fn(() => ""),
  createActionsExcel: vi.fn(() => new ArrayBuffer(0)),
  createActionsTxt: vi.fn(() => ""),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("team isolation: signups (personal data)", () => {
  it("EXPERT can fetch signups of their own team", async () => {
    await mockAuth(EXPERT_TEAM_A);

    // Action belongs to team A
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      createdById: "expert-x",
      teams: [{ teamId: "team-a" }],
    });
    mockPrisma.signup.findMany.mockResolvedValue([
      { id: "a1", firstName: "Max", lastName: "Muster", email: "max@test.de", phone: "0171234", signalName: null },
    ]);

    const { GET } = await import("@/app/api/actions/[id]/signups/route");
    const req = createRequest("/api/actions/action-1/signups");
    const res = await GET(req, { params: Promise.resolve({ id: "action-1" }) });

    expect(res.status).toBe(200);
    const data = await jsonOf(res);
    expect(data).toHaveLength(1);
    expect(data[0].firstName).toBe("Max");

    // The unsubscribe token must not reach the browser
    const { select } = mockPrisma.signup.findMany.mock.calls[0][0];
    expect(select).toBeDefined();
    expect(select).not.toHaveProperty(field<Prisma.SignupSelect>("cancelToken"));
  });

  it("EXPERT can NOT fetch signups of a foreign team → 403", async () => {
    await mockAuth(EXPERT_TEAM_A);

    // Action belongs to team B – NOT team A
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-2",
      createdById: "expert-b",
      teams: [{ teamId: "team-b" }],
    });

    const { GET } = await import("@/app/api/actions/[id]/signups/route");
    const req = createRequest("/api/actions/action-2/signups");
    const res = await GET(req, { params: Promise.resolve({ id: "action-2" }) });

    expect(res.status).toBe(403);
    const body = await jsonOf(res);
    expect(body.code).toBe("forbidden");

    // Make sure no signup data was fetched
    expect(mockPrisma.signup.findMany).not.toHaveBeenCalled();
  });

  it("ADMIN can fetch signups of all teams", async () => {
    await mockAuth(ADMIN_SESSION);

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-2",
      createdById: "expert-b",
      teams: [{ teamId: "team-b" }],
    });
    mockPrisma.signup.findMany.mockResolvedValue([
      { id: "a1", firstName: "Lisa", lastName: "Test", email: "lisa@test.de" },
    ]);

    const { GET } = await import("@/app/api/actions/[id]/signups/route");
    const req = createRequest("/api/actions/action-2/signups");
    const res = await GET(req, { params: Promise.resolve({ id: "action-2" }) });

    expect(res.status).toBe(200);
  });

  it("EXPERT sees signups when their team is one of several teams of the action", async () => {
    await mockAuth(EXPERT_TEAM_A);

    // Action created by team B and also assigned to team A
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-3",
      createdById: "expert-b",
      teams: [{ teamId: "team-b" }, { teamId: "team-a" }],
    });
    mockPrisma.signup.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/[id]/signups/route");
    const req = createRequest("/api/actions/action-3/signups");
    const res = await GET(req, { params: Promise.resolve({ id: "action-3" }) });

    expect(res.status).toBe(200);
  });

  it("EXPERT sees signups of actions they created, even when only foreign teams are assigned", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-4",
      createdById: "expert-a",
      teams: [{ teamId: "team-b" }],
    });
    mockPrisma.signup.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/[id]/signups/route");
    const req = createRequest("/api/actions/action-4/signups");
    const res = await GET(req, { params: Promise.resolve({ id: "action-4" }) });

    expect(res.status).toBe(200);
  });
});

describe("team isolation: delete signup", () => {
  it("EXPERT can NOT delete a signup of a foreign action via their own action → 404", async () => {
    await mockAuth(EXPERT_TEAM_A);

    // Own action in the path, but signupId belongs to a foreign action
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "own",
      createdById: "expert-x",
      teams: [{ teamId: "team-a" }],
    });
    mockPrisma.signup.deleteMany.mockResolvedValue({ count: 0 });

    const { DELETE } = await import("@/app/api/actions/[id]/signups/[signupId]/route");
    const req = createRequest("/api/actions/own/signups/foreign", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "own", signupId: "foreign" }) });

    expect(res.status).toBe(404);
    expect(mockPrisma.signup.deleteMany).toHaveBeenCalledWith({
      where: { id: "foreign", actionId: "own" },
    });
  });

  it("EXPERT can delete a signup of their own action", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "own",
      createdById: "expert-x",
      teams: [{ teamId: "team-a" }],
    });
    mockPrisma.signup.deleteMany.mockResolvedValue({ count: 1 });

    const { DELETE } = await import("@/app/api/actions/[id]/signups/[signupId]/route");
    const req = createRequest("/api/actions/own/signups/a1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "own", signupId: "a1" }) });

    expect(res.status).toBe(200);
  });

  it("EXPERT can NOT delete signups of a foreign action → 403", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-2",
      createdById: "expert-b",
      teams: [{ teamId: "team-b" }],
    });

    const { DELETE } = await import("@/app/api/actions/[id]/signups/[signupId]/route");
    const req = createRequest("/api/actions/action-2/signups/a1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "action-2", signupId: "a1" }) });

    expect(res.status).toBe(403);
    expect(mockPrisma.signup.deleteMany).not.toHaveBeenCalled();
  });
});

describe("team isolation: edit actions", () => {
  it("EXPERT can NOT edit an action of a foreign team → 403", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-2",
      createdById: "expert-b",
      teams: [{ teamId: "team-b" }],
      signups: [],
      address: "Alte Straße 1",
      date: new Date("2025-06-01"),
      startTime: "10:00",
      endTime: "12:00",
    });

    const { PUT } = await import("@/app/api/actions/[id]/route");
    const req = createJsonRequest("/api/actions/action-2", {
      title: "Gehackt",
      date: "2025-06-01",
      startTime: "10:00",
      endTime: "12:00",
      address: "Neue Straße 1",
      districtId: "district-1",
      contactName: "Test",
      contactEmail: "test@test.de",
      contactPhone: "0170000",
    }, "PUT");

    const res = await PUT(req, { params: Promise.resolve({ id: "action-2" }) });

    expect(res.status).toBe(403);
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });

  it("EXPERT can NOT delete an action of a foreign team → 403", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-2",
      createdById: "expert-b",
      teams: [{ teamId: "team-b" }],
      signups: [],
    });

    const { DELETE } = await import("@/app/api/actions/[id]/route");
    const req = createRequest("/api/actions/action-2", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "action-2" }) });

    expect(res.status).toBe(403);
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });
});

describe("team isolation: data export", () => {
  it("EXPERT export filters on their own team automatically", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.signup.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/signups/export/route");
    const req = createRequest("/api/signups/export?format=txt");
    const res = await GET(req);

    expect(res.status).toBe(200);

    // Check that the Prisma call contains the team filter
    const callArgs = mockPrisma.signup.findMany.mock.calls[0][0];
    expect(callArgs.where?.action).toEqual({ OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }] });
  });

  it("EXPERT can NOT export data of other teams (teamId parameter is ignored)", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.signup.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/signups/export/route");
    // Attempt to export team B
    const req = createRequest("/api/signups/export?format=txt&teamId=team-b");
    const res = await GET(req);

    expect(res.status).toBe(200);

    // Even when teamId=team-b is passed, the filter must use team-a
    const callArgs = mockPrisma.signup.findMany.mock.calls[0][0];
    expect(callArgs.where?.action).toEqual({ OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }] });
  });

  it("EXPERT without a team exports only signups of actions they created", async () => {
    await mockAuth(EXPERT_WITHOUT_TEAM);

    mockPrisma.signup.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/signups/export/route");
    const req = createRequest("/api/signups/export?format=txt");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.signup.findMany.mock.calls[0][0];
    expect(callArgs.where?.action).toEqual({ OR: [{ createdById: "expert-without-team" }] });
  });

  it("EXPERT without a team can NOT export foreign signups via the teamId parameter", async () => {
    await mockAuth(EXPERT_WITHOUT_TEAM);

    mockPrisma.signup.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/signups/export/route");
    const req = createRequest("/api/signups/export?format=txt&teamId=team-b");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.signup.findMany.mock.calls[0][0];
    expect(callArgs.where?.action).toEqual({ OR: [{ createdById: "expert-without-team" }] });
  });
});

describe("team isolation: action export (actions/export)", () => {
  it("EXPERT export filters on their own team automatically", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where?.OR).toEqual({ OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }] }.OR);
  });

  it("EXPERT can NOT export actions of other teams (teamId parameter is ignored)", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt&teamId=team-b");
    const res = await GET(req);

    expect(res.status).toBe(200);

    // Even when teamId=team-b is passed, the filter must use team-a
    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where?.OR).toEqual({ OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }] }.OR);
    expect(callArgs.where).not.toHaveProperty(field<Prisma.ActionWhereInput>("teams"));
  });

  it("EXPERT without a team exports only actions they created", async () => {
    await mockAuth(EXPERT_WITHOUT_TEAM);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt&teamId=team-b");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where).not.toHaveProperty(field<Prisma.ActionWhereInput>("teams"));
    expect(callArgs.where?.OR).toEqual([{ createdById: "expert-without-team" }]);
  });

  it("ADMIN sees all actions without a filter", async () => {
    await mockAuth(ADMIN_SESSION);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where).not.toHaveProperty(field<Prisma.ActionWhereInput>("teams"));
    expect(callArgs.where).not.toHaveProperty(field<Prisma.ActionWhereInput>("OR"));
  });

  it("ADMIN can filter by teamId", async () => {
    await mockAuth(ADMIN_SESSION);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt&teamId=team-b");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where?.teams).toEqual({ some: { teamId: "team-b" } });
  });

  it("EXPERT can filter by their own team without losing team isolation", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt&teamId=team-a");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where?.teams).toEqual({ some: { teamId: "team-a" } });
    expect(callArgs.where?.OR).toEqual([{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }]);
  });

  it("mine limits the export to actions created by the user", async () => {
    await mockAuth(ADMIN_SESSION);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt&mine=true");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where?.createdById).toBe(ADMIN_SESSION.user.id);
  });

  it("hidePast leaves out actions older than one day", async () => {
    await mockAuth(ADMIN_SESSION);

    mockPrisma.action.findMany.mockResolvedValue([]);

    const { GET } = await import("@/app/api/actions/export/route");
    const req = createRequest("/api/actions/export?format=txt&hidePast=true");
    const res = await GET(req);

    expect(res.status).toBe(200);

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 1);
    cutoff.setHours(0, 0, 0, 0);
    const callArgs = mockPrisma.action.findMany.mock.calls[0][0];
    expect(callArgs.where).toMatchObject({ date: { gte: cutoff } });
  });
});

describe("PII protection: public action access", () => {
  const actionWithPII = {
    id: "action-1",
    createdById: "expert-a",
    contactName: "Max Muster",
    contactEmail: "max@test.de",
    contactPhone: "0171234",
    district: { id: "district-1", name: "WK1", number: 1 },
    teams: [{ team: { id: "team-a", name: "Team A" } }],
    _count: { signups: 3 },
  } satisfies MockRow<"action">;

  it("unauthenticated caller sees no contact PII", async () => {
    await mockAuth(null);

    mockPrisma.action.findUnique.mockResolvedValue(actionWithPII);

    const { GET } = await import("@/app/api/actions/[id]/route");
    const req = createRequest("/api/actions/action-1");
    const res = await GET(req, { params: Promise.resolve({ id: "action-1" }) });

    expect(res.status).toBe(200);
    const data = await jsonOf(res);

    expect(data.contactName).toBe("M.M.");
    expect(data.contactEmail).toBeUndefined();
    expect(data.contactPhone).toBeUndefined();
  });

  it("authenticated user sees contact PII", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findUnique.mockResolvedValue(actionWithPII);

    const { GET } = await import("@/app/api/actions/[id]/route");
    const req = createRequest("/api/actions/action-1");
    const res = await GET(req, { params: Promise.resolve({ id: "action-1" }) });

    expect(res.status).toBe(200);
    const data = await jsonOf(res);

    expect(data.contactName).toBe("Max Muster");
    expect(data.contactEmail).toBe("max@test.de");
    expect(data.contactPhone).toBe("0171234");
  });
});

describe("team isolation: bulk recategorization", () => {
  it("EXPERT bulk update sets the team filter in where", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.updateMany.mockResolvedValue({ count: 1 });

    const { PATCH } = await import("@/app/api/actions/route");
    const req = createJsonRequest(
      "/api/actions",
      { ids: ["action-1", "foreign-action"], category: "CANVASSING" },
      "PATCH"
    );
    const res = await PATCH(req);

    expect(res.status).toBe(200);

    const where = mockPrisma.action.updateMany.mock.calls[0][0].where;
    // Without this filter an EXPERT could recategorize foreign actions
    expect(where?.OR).toEqual({ OR: [{ teams: { some: { teamId: { in: ["team-a"] } } } }, { createdById: "expert-a" }] }.OR);
    expect(where?.id).toEqual({ in: ["action-1", "foreign-action"] });
  });

  it("foreign action IDs stay unchanged (count 0)", async () => {
    await mockAuth(EXPERT_TEAM_A);
    // Prisma matches no row because the IDs belong to team B
    mockPrisma.action.updateMany.mockResolvedValue({ count: 0 });

    const { PATCH } = await import("@/app/api/actions/route");
    const req = createJsonRequest(
      "/api/actions",
      { ids: ["team-b-action"], category: "INFO_STAND" },
      "PATCH"
    );
    const res = await PATCH(req);

    expect(res.status).toBe(200);
    const data = await jsonOf(res);
    expect(data.count).toBe(0);
  });

  it("ADMIN bulk update without team filter", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.updateMany.mockResolvedValue({ count: 2 });

    const { PATCH } = await import("@/app/api/actions/route");
    const req = createJsonRequest(
      "/api/actions",
      { ids: ["a1", "a2"], category: "OTHER" },
      "PATCH"
    );
    const res = await PATCH(req);

    expect(res.status).toBe(200);
    const where = mockPrisma.action.updateMany.mock.calls[0][0].where;
    expect(where?.OR).toBeUndefined();
  });

  it("bulk update sends no emails and doesn't change the status", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.updateMany.mockResolvedValue({ count: 1 });
    const { sendEmail } = await import("@/lib/email");

    const { PATCH } = await import("@/app/api/actions/route");
    const req = createJsonRequest(
      "/api/actions",
      { ids: ["action-1"], category: "CANVASSING" },
      "PATCH"
    );
    await PATCH(req);

    expect(sendEmail).not.toHaveBeenCalled();
    const data = mockPrisma.action.updateMany.mock.calls[0][0].data;
    expect(data).toEqual({ category: "CANVASSING" });
    expect(data.status).toBeUndefined();
  });
});
