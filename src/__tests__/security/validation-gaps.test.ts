/**
 * Security tests: smaller validation gaps
 *
 * - names without line breaks, the Signal export stays one line per signup
 * - PUT /api/teams checks the body with Zod
 * - invalid filter values in GET /api/actions do not lead to 500
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, ADMIN_SESSION, createJsonRequest } from "./helpers";
import type { Prisma } from "@prisma/client";
import { mockModel, type MockClient } from "../prisma-mock";
import { field } from "../fields";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const mockPrisma = {
  action: mockModel("action", "findMany"),
  team: mockModel("team", "update"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
});

describe("names and Signal text export", () => {
  it("first name with a line break is rejected", async () => {
    const { signupSchema } = await import("@/lib/validators");
    const result = signupSchema.safeParse({
      actionIds: ["a"],
      firstName: "Max\nFREIE PLÄTZE: 0",
      lastName: "Muster",
      email: "max@test.de",
      phone: "030123456",
      privacy: true,
    });
    expect(result.success).toBe(false);
  });

  it("umlauts, hyphens and accents stay allowed", async () => {
    const { signupSchema } = await import("@/lib/validators");
    const result = signupSchema.safeParse({
      actionIds: ["a"],
      firstName: "Zoë-Marié",
      lastName: "Müller-Lüdenscheidt",
      email: "zoe@test.de",
      phone: "030123456",
      privacy: true,
    });
    expect(result.success).toBe(true);
  });

  it("TXT export: old data with line breaks still gives one line per signup", async () => {
    const { createSignupsTxt } = await vi.importActual<typeof import("@/lib/excel")>("@/lib/excel");
    const action = {
      email: "x@test.de",
      actionTitle: "Infostand",
      actionDate: "01.06.2099",
      actionLocation: "Alexanderplatz",
      actionDateWithWeekday: "Mo, 01.06.2099",
      actionStartTime: "10:00",
      actionEndTime: "12:00",
      actionContactName: "Lara Test",
    };
    const txt = createSignupsTxt([
      { ...action, firstName: "Max\r\nNeue Zeile", lastName: "Muster", phone: "030\n123", signalName: null },
      { ...action, firstName: "Lisa", lastName: "Test", phone: null, signalName: "lisa.01" },
    ]);
    expect(txt.split("\n")).toEqual(["Max Neue Zeile Muster – Tel: 030 123", "Lisa Test – Signal: lisa.01"]);
  });
});

describe("PUT /api/teams", () => {
  it("invalid body (name as an object) → 400, no change", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/teams/[id]/route");
    const res = await PUT(createJsonRequest("/api/teams/t1", { name: { set: "x" } }, "PUT"), { params: Promise.resolve({ id: "t1" }) });
    expect(res.status).toBe(400);
    expect(mockPrisma.team.update).not.toHaveBeenCalled();
  });

  it("valid body → update with the checked values", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.team.update.mockResolvedValue({ id: "t1", name: "Team Nord" });
    const { PUT } = await import("@/app/api/teams/[id]/route");
    const res = await PUT(createJsonRequest("/api/teams/t1", { name: "Team Nord", extra: "x" }, "PUT"), { params: Promise.resolve({ id: "t1" }) });
    expect(res.status).toBe(200);
    expect(mockPrisma.team.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "t1" }, data: { name: "Team Nord", districtId: null } })
    );
  });
});

describe("GET /api/actions: invalid filter values", () => {
  it("district=abc and from=kaputt → 200, filters are ignored", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    const res = await GET(new NextRequest("http://localhost:3000/api/actions?district=abc&from=kaputt&to=x"));
    expect(res.status).toBe(200);
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("district"));
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("AND"));
    const date = where?.date as Prisma.DateTimeFilter;
    expect(date.gte).toBeInstanceOf(Date);
    expect(Number.isNaN((date.gte as Date).getTime())).toBe(false);
    expect(date).not.toHaveProperty(field<Prisma.DateTimeFilter>("lte"));
  });

  it("valid filters are still applied", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?district=1,x,3&from=2099-01-01&to=2099-01-31"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where?.AND).toEqual([
      { OR: [{ district: { number: { in: [1, 3] } } }, { districtId: null }] },
    ]);
    expect(where).toMatchObject({ date: { lte: new Date("2099-01-31") } });
  });

  it("shared link: only these actions, still only active and upcoming ones", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?public=true&actions=a1,a2"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where?.id).toEqual({ in: ["a1", "a2"] });
    expect(where?.status).toEqual({ in: ["ACTIVE", "CHANGED"] });
    expect((where?.date as Prisma.DateTimeFilter).gte).toBeInstanceOf(Date);
  });

  it("shared link: invalid IDs are dropped, at most 20", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    const many = Array.from({ length: 30 }, (_, i) => `id${i}`).join(",");
    await GET(new NextRequest(`http://localhost:3000/api/actions?actions=${"x".repeat(41)},a%20b,${many}`));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    const ids = (where?.id as Prisma.StringFilter).in;
    expect(ids).toHaveLength(20);
    expect(ids?.[0]).toBe("id0");
  });

  it("shared link without a valid ID does not filter", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?actions=a%20b,,"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("id"));
  });
});

describe("upper limits for ID lists", () => {
  it("bulk category: at most 1000 actions, IDs at most 40 characters", async () => {
    const { bulkCategorySchema } = await import("@/lib/validators");
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `action-${i}`);
    expect(bulkCategorySchema.safeParse({ ids: ids(1000), category: "FLYERING" }).success).toBe(true);
    expect(bulkCategorySchema.safeParse({ ids: ids(1001), category: "FLYERING" }).success).toBe(false);
    expect(bulkCategorySchema.safeParse({ ids: ["x".repeat(41)], category: "FLYERING" }).success).toBe(false);
  });

  it("team lists of users and actions: at most 50 entries", async () => {
    const { userSchema, userUpdateSchema } = await import("@/lib/validators");
    const teamIds = (n: number) => Array.from({ length: n }, (_, i) => `team-${i}`);
    const user = { firstName: "Test", lastName: "", email: "t@example.org", password: "long-password-123", role: "EXPERT" };
    expect(userSchema.safeParse({ ...user, teamIds: teamIds(50) }).success).toBe(true);
    expect(userSchema.safeParse({ ...user, teamIds: teamIds(51) }).success).toBe(false);
    expect(userUpdateSchema.safeParse({ id: "u1", teamIds: teamIds(51) }).success).toBe(false);
  });
});
