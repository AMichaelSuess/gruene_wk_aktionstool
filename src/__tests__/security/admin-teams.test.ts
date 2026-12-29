/**
 * Security tests: team assignment when creating, editing and importing
 *
 * An action can belong to several teams (e.g. a topic team plus a local team).
 * Admins and experts may assign any teams. Admins may deliberately choose
 * none. Whoever edits a foreign action must keep at least one of their own
 * teams assigned, so they don't lock themselves out.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, createJsonRequest, EXPERT_TEAM_A, type MockSession } from "./helpers";
import type { Prisma } from "@prisma/client";
import type { MockRow, MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { field } from "../fields";
import { actionRow } from "../action-row";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

// vi.hoisted, because @/lib/action-teams is imported statically above and
// already needs the mocked Prisma client then
const mockPrisma = await vi.hoisted(async () => {
  const { mockModel } = await import("../prisma-mock");
  return {
    action: mockModel("action", "findUnique", "findFirst", "create", "update"),
    team: mockModel("team", "count", "findMany"),
    district: mockModel("district", "count", "findMany"),
  } satisfies MockClient;
});

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
  cancellationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const excelRow = {
  title: "Infostand",
  date: "01.06.2099",
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1, 10178 Berlin",
  district: 1,
  category: "INFO_STAND" as const,
  contactName: "Max Muster",
  contactEmail: "max@test.de",
  contactPhone: "0171234567",
};

vi.mock("@/lib/excel", () => ({
  parseExcelFile: vi.fn(async () => [excelRow]),
  // The test file is not a real .xlsx; treat the size check as passed here
  xlsxUncompressedSize: vi.fn(() => 1),
  convertDateToISO: (date: string) => {
    const m = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : date;
  },
}));

const KNOWN_TEAMS = [
  { id: "team-a", name: "Team A" },
  { id: "team-b", name: "Team B" },
  { id: "team-c", name: "Team Ost" },
] satisfies MockRow<"team">[];

// Admin who is a member of exactly one team
const ADMIN_IN_TEAM_A: MockSession = {
  user: {
    id: "admin-1",
    name: "Admin User",
    email: "admin@test.de",
    role: "ADMIN",
    teamIds: ["team-a"],
  },
};

const actionBody = {
  title: "Infostand",
  date: "2099-06-01",
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1, 10178 Berlin",
  districtId: "district-1",
  category: "INFO_STAND" as const,
  contactName: "Max Muster",
  contactEmail: "max@test.de",
  contactPhone: "0171234567",
};

function importRequest(teamIds: string[] = []): NextRequest {
  const formData = new FormData();
  formData.append("file", new File(["x"], "actions.xlsx"));
  formData.append("import", "true");
  for (const teamId of teamIds) formData.append("teamIds", teamId);
  return createRequest("/api/actions/import", { method: "POST", body: formData });
}

function previewRequest(): NextRequest {
  const formData = new FormData();
  formData.append("file", new File(["x"], "actions.xlsx"));
  return createRequest("/api/actions/import", { method: "POST", body: formData });
}

function createdTeamIds(callIndex = 0): string[] {
  const data = mockPrisma.action.create.mock.calls[callIndex][0].data;
  const created = data.teams?.create as Prisma.ActionTeamUncheckedCreateWithoutActionInput[];
  return created.map((t) => t.teamId);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.district.count.mockResolvedValue(1);
  mockPrisma.action.create.mockResolvedValue({ id: "new" });
  mockPrisma.action.findFirst.mockResolvedValue(null);
  mockPrisma.district.findMany.mockResolvedValue([{ id: "district-1", number: 1 }]);
  mockPrisma.team.findMany.mockResolvedValue(KNOWN_TEAMS);
  mockPrisma.team.count.mockImplementation(
    async ({ where }) =>
      (where?.id as { in: string[] }).in.filter((id) => KNOWN_TEAMS.some((t) => t.id === id)).length
  );
});

describe("team assignment: create an action", () => {
  it("ADMIN can choose several teams, including ones they are not a member of", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const { POST } = await import("@/app/api/actions/route");
    const res = await POST(
      createJsonRequest("/api/actions", { ...actionBody, teamIds: ["team-b", "team-c"] })
    );

    expect(res.status).toBe(201);
    expect(createdTeamIds()).toEqual(["team-b", "team-c"]);
  });

  it("ADMIN without a team choice creates an action without a team (not assigned to their own team)", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const { POST } = await import("@/app/api/actions/route");
    const res = await POST(createJsonRequest("/api/actions", { ...actionBody, teamIds: [] }));

    expect(res.status).toBe(201);
    expect(createdTeamIds()).toEqual([]);
  });

  it("EXPERT can assign their own and a foreign team (topic team plus local team)", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const { POST } = await import("@/app/api/actions/route");
    const res = await POST(
      createJsonRequest("/api/actions", { ...actionBody, teamIds: ["team-a", "team-c"] })
    );

    expect(res.status).toBe(201);
    expect(createdTeamIds()).toEqual(["team-a", "team-c"]);
  });

  it("EXPERT can assign an action to a foreign team only (keeps access as the creator)", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const { POST } = await import("@/app/api/actions/route");
    const res = await POST(createJsonRequest("/api/actions", { ...actionBody, teamIds: ["team-c"] }));

    expect(res.status).toBe(201);
    expect(createdTeamIds()).toEqual(["team-c"]);
    expect(mockPrisma.action.create.mock.calls[0][0].data.createdById).toBe("expert-a");
  });

  it("EXPERT without a team choice gets their own team", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const { POST } = await import("@/app/api/actions/route");
    const res = await POST(createJsonRequest("/api/actions", actionBody));

    expect(res.status).toBe(201);
    expect(createdTeamIds()).toEqual(["team-a"]);
  });

  it("duplicate team IDs are assigned only once", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const { POST } = await import("@/app/api/actions/route");
    const res = await POST(
      createJsonRequest("/api/actions", { ...actionBody, teamIds: ["team-a", "team-a"] })
    );

    expect(res.status).toBe(201);
    expect(createdTeamIds()).toEqual(["team-a"]);
  });

  it("unknown team ID → 400, no action created", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const { POST } = await import("@/app/api/actions/route");
    const res = await POST(
      createJsonRequest("/api/actions", { ...actionBody, teamIds: ["team-a", "does-not-exist"] })
    );

    expect(res.status).toBe(400);
    expect((await jsonOf(res)).code).toBe("unknownTeam");
    expect(mockPrisma.action.create).not.toHaveBeenCalled();
  });
});

describe("team assignment: edit an action", () => {
  // Action by someone else, assigned to Team A
  const existing = {
    id: "action-1",
    ...actionRow(actionBody),
    date: new Date("2099-06-01"),
    teams: [{ teamId: "team-a" }],
    status: "ACTIVE",
    createdById: "expert-x",
    signups: [],
  } satisfies MockRow<"action">;

  async function put(body: Record<string, unknown>, action = existing) {
    mockPrisma.action.findUnique.mockResolvedValue(action);
    mockPrisma.action.update.mockResolvedValue(action);
    const { PUT } = await import("@/app/api/actions/[id]/route");
    const req = createJsonRequest("/api/actions/action-1", body, "PUT");
    return PUT(req, { params: Promise.resolve({ id: "action-1" }) });
  }

  it("ADMIN can remove all team assignments", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const res = await put({ ...actionBody, teamIds: [] });

    expect(res.status).toBe(200);
    expect(mockPrisma.action.update.mock.calls[0][0].data.teams).toEqual({
      deleteMany: {},
      create: [],
    });
  });

  it("EXPERT can add a foreign team", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const res = await put({ ...actionBody, teamIds: ["team-a", "team-c"] });

    expect(res.status).toBe(200);
    expect(mockPrisma.action.update.mock.calls[0][0].data.teams).toEqual({
      deleteMany: {},
      create: [{ teamId: "team-a" }, { teamId: "team-c" }],
    });
  });

  it("EXPERT can NOT remove their last own team from a foreign action → 400", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const res = await put({ ...actionBody, teamIds: ["team-c"] });

    expect(res.status).toBe(400);
    expect((await jsonOf(res)).code).toBe("keepOwnTeam");
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });

  it("EXPERT who created the action may remove their own team", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const res = await put({ ...actionBody, teamIds: ["team-c"] }, { ...existing, createdById: "expert-a" });

    expect(res.status).toBe(200);
    expect(mockPrisma.action.update.mock.calls[0][0].data).toMatchObject({ teams: { create: [{ teamId: "team-c" }] } });
  });

  it("without teamIds in the body the team assignment stays unchanged", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const res = await put(actionBody);

    expect(res.status).toBe(200);
    expect(mockPrisma.action.update.mock.calls[0][0].data).not.toHaveProperty(field<Prisma.ActionUpdateInput>("teams"));
  });

  it("unknown team ID → 400, no change", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const res = await put({ ...actionBody, teamIds: ["does-not-exist"] });

    expect(res.status).toBe(400);
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });

  // Shared action of Team A and Team B, created by a third person
  const shared = { ...existing, teams: [{ teamId: "team-a" }, { teamId: "team-b" }] };

  it("EXPERT can NOT remove a foreign team from a shared action → 403", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const res = await put({ ...actionBody, teamIds: ["team-a"] }, shared);

    expect(res.status).toBe(403);
    expect((await jsonOf(res)).code).toBe("removeForeignTeam");
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });

  it("EXPERT may remove their own team from a shared action if one of their own remains", async () => {
    await mockAuth({ ...EXPERT_TEAM_A, user: { ...EXPERT_TEAM_A.user, teamIds: ["team-a", "team-c"] } });

    const res = await put(
      { ...actionBody, teamIds: ["team-b", "team-c"] },
      { ...shared, teams: [{ teamId: "team-a" }, { teamId: "team-b" }, { teamId: "team-c" }] }
    );

    expect(res.status).toBe(200);
  });

  it("whoever created the action may also remove foreign teams", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const res = await put({ ...actionBody, teamIds: ["team-a"] }, { ...shared, createdById: "expert-a" });

    expect(res.status).toBe(200);
  });

  it("ADMIN may remove foreign teams", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const res = await put({ ...actionBody, teamIds: ["team-a"] }, shared);

    expect(res.status).toBe(200);
  });
});

describe("view an action: contact details only with access", () => {
  const foreign = {
    id: "action-9",
    title: actionBody.title,
    date: new Date("2099-06-01"),
    startTime: actionBody.startTime,
    endTime: actionBody.endTime,
    address: actionBody.address,
    districtId: actionBody.districtId,
    category: actionBody.category,
    contactName: actionBody.contactName,
    contactEmail: actionBody.contactEmail,
    contactPhone: actionBody.contactPhone,
    teams: [{ team: { id: "team-b", name: "Team B" } }],
    _count: { signups: 0 },
    district: null,
    createdById: "expert-b",
  } satisfies MockRow<"action">;

  async function get(action: MockRow<"action">) {
    mockPrisma.action.findUnique.mockResolvedValue(action);
    const { GET } = await import("@/app/api/actions/[id]/route");
    const req = createRequest("/api/actions/action-9");
    return jsonOf(await GET(req, { params: Promise.resolve({ id: "action-9" }) }));
  }

  it("EXPERT of another team sees no email/phone of the contact", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const data = await get(foreign);
    expect(data.title).toBe(actionBody.title);
    expect(data).not.toHaveProperty(field<MockRow<"action">>("contactEmail"));
    expect(data).not.toHaveProperty(field<MockRow<"action">>("contactPhone"));
    expect(data).not.toHaveProperty(field<MockRow<"action">>("createdById"));
  });

  it("EXPERT with access (own team) sees the contact details", async () => {
    await mockAuth(EXPERT_TEAM_A);
    const data = await get({ ...foreign, teams: [{ team: { id: "team-a", name: "Team A" } }] });
    expect(data.contactEmail).toBe(actionBody.contactEmail);
  });

  it("ADMIN sees the contact details", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);
    const data = await get(foreign);
    expect(data.contactEmail).toBe(actionBody.contactEmail);
  });
});

describe("team assignment in the Excel import", () => {
  it("ADMIN can import into teams they are not a member of", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(importRequest(["team-b", "team-c"]));

    expect(res.status).toBe(200);
    expect(createdTeamIds()).toEqual(["team-b", "team-c"]);
  });

  it("ADMIN without a team choice imports without a team", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(importRequest());

    expect(res.status).toBe(200);
    expect(createdTeamIds()).toEqual([]);
  });

  it("EXPERT can import into a foreign team", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(importRequest(["team-a", "team-c"]));

    expect(res.status).toBe(200);
    expect(createdTeamIds()).toEqual(["team-a", "team-c"]);
  });

  it("EXPERT without a team choice imports into their own team", async () => {
    await mockAuth(EXPERT_TEAM_A);

    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(importRequest());

    expect(res.status).toBe(200);
    expect(createdTeamIds()).toEqual(["team-a"]);
  });

  it('column "Teams" takes precedence over the selection (names ignore case)', async () => {
    await mockAuth(EXPERT_TEAM_A);
    const { parseExcelFile } = await import("@/lib/excel");
    vi.mocked(parseExcelFile).mockResolvedValueOnce([
      { ...excelRow, teams: ["team ost", "Team A"] },
      { ...excelRow, title: "Ohne Teams-Spalte" },
    ]);

    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(importRequest(["team-b"]));

    expect(res.status).toBe(200);
    expect(createdTeamIds(0)).toEqual(["team-c", "team-a"]);
    expect(createdTeamIds(1)).toEqual(["team-b"]);
  });

  it('unknown team name in the column "Teams" makes the row invalid', async () => {
    await mockAuth(EXPERT_TEAM_A);
    const { parseExcelFile } = await import("@/lib/excel");
    vi.mocked(parseExcelFile).mockResolvedValueOnce([
      { ...excelRow, teams: ["Team Nirgendwo"] },
    ]);

    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(previewRequest());

    expect(res.status).toBe(200);
    const data = await jsonOf(res);
    expect(data.results[0].valid).toBe(false);
    expect(data.results[0].errors).toContainEqual({ field: "teams", rule: "unknownTeam", value: "Team Nirgendwo" });
  });

  it("unknown team ID in the selection → 400, nothing imported", async () => {
    await mockAuth(ADMIN_IN_TEAM_A);

    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(importRequest(["does-not-exist"]));

    expect(res.status).toBe(400);
    expect(mockPrisma.action.create).not.toHaveBeenCalled();
  });
});
