/**
 * Which date an action may have
 *
 * Create and import: from today on, so that short-notice actions can be
 * entered too. Edit: the previous date always stays allowed, also on the day
 * of the action and after it (meeting point changes, fixing typos
 * afterwards); only a new date must not lie in the past.
 * "Today" is the day in Berlin, not in UTC, where the server runs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mockAuth, createJsonRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "../security/helpers";
import { actionSchema, actionUpdateSchema } from "@/lib/validators";
import { todayInBerlin } from "@/lib/action-time";
import type { MockRow, MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { actionRow } from "../action-row";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = await vi.hoisted(async () => {
  const { mockModel } = await import("../prisma-mock");
  return {
    action: mockModel("action", "findUnique", "findFirst", "create", "update"),
    team: mockModel("team", "count", "findMany"),
    district: mockModel("district", "count", "findMany"),
  } satisfies MockClient;
});
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn(async () => null) }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));

const parseSpy = vi.fn<typeof import("@/lib/excel").parseExcelFile>();
vi.mock("@/lib/excel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/excel")>();
  return { ...actual, parseExcelFile: (buffer: ArrayBuffer) => parseSpy(buffer) };
});

// 20.12.2026, 00:30 in Berlin (CET = UTC+1); in UTC it is still the 19th
const NOW = new Date("2026-12-19T23:30:00Z");
const TODAY = "2026-12-20";
const YESTERDAY = "2026-12-19";

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.district.count.mockResolvedValue(1);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

const actionBody = {
  title: "Infostand",
  date: TODAY,
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1, 10178 Berlin",
  districtId: "district-1",
  category: "OTHER" as const,
  contactName: "Max Muster",
  contactEmail: "max@test.de",
  contactPhone: "0171234567",
};

describe("todayInBerlin", () => {
  it("changes the day at midnight Berlin time, not UTC", () => {
    expect(todayInBerlin(new Date("2026-12-19T22:59:00Z"))).toBe("2026-12-19");
    expect(todayInBerlin(new Date("2026-12-19T23:00:00Z"))).toBe("2026-12-20");
  });

  it("respects daylight saving time (UTC+2)", () => {
    expect(todayInBerlin(new Date("2026-07-01T21:59:00Z"))).toBe("2026-07-01");
    expect(todayInBerlin(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
  });
});

describe("actionSchema (create)", () => {
  it("allows an action for today", () => {
    expect(actionSchema.safeParse(actionBody).success).toBe(true);
  });

  it("rejects yesterday, even when it is still yesterday in UTC", () => {
    const result = actionSchema.safeParse({ ...actionBody, date: YESTERDAY });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("dateInPast");
    expect(result.error?.issues[0].path).toEqual(["date"]);
  });
});

describe("actionUpdateSchema (edit)", () => {
  it("keeps the previous date, even when it is today", () => {
    expect(actionUpdateSchema(TODAY).safeParse(actionBody).success).toBe(true);
  });

  it("keeps the previous date, even when it has already passed", () => {
    expect(actionUpdateSchema("2026-12-01").safeParse({ ...actionBody, date: "2026-12-01" }).success).toBe(true);
  });

  it("allows moving an action to today", () => {
    expect(actionUpdateSchema("2026-12-24").safeParse(actionBody).success).toBe(true);
  });

  it("rejects a new date in the past", () => {
    const result = actionUpdateSchema(TODAY).safeParse({ ...actionBody, date: YESTERDAY });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("dateInPast");
  });
});

describe("POST /api/actions", () => {
  it("creates an action for today", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.action.create.mockResolvedValue({ id: "new" });
    const { POST } = await import("@/app/api/actions/route");

    const res = await POST(createJsonRequest("/api/actions", actionBody));

    expect(res.status).toBe(201);
    expect(mockPrisma.action.create).toHaveBeenCalled();
  });
});

describe("PUT /api/actions/[id]", () => {
  async function put(previousDate: string, body: Record<string, unknown>) {
    const existing = {
      id: "action-1",
      ...actionRow(actionBody),
      date: new Date(previousDate),
      teams: [{ teamId: "team-1" }],
      status: "ACTIVE",
      createdById: "admin-1",
      signups: [],
    } satisfies MockRow<"action">;
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(existing);
    mockPrisma.action.update.mockResolvedValue(existing);
    const { PUT } = await import("@/app/api/actions/[id]/route");
    return PUT(createJsonRequest("/api/actions/action-1", body, "PUT"), {
      params: Promise.resolve({ id: "action-1" }),
    });
  }

  it("changes the meeting point on the day of the action", async () => {
    const res = await put(TODAY, { ...actionBody, address: "Rosenthaler Platz, 10119 Berlin" });
    expect(res.status).toBe(200);
    expect(mockPrisma.action.update.mock.calls[0][0].data.address).toBe("Rosenthaler Platz, 10119 Berlin");
  });

  it("an address that is not found removes the map point of the old one", async () => {
    await put(TODAY, { ...actionBody, address: "Rosentaler Plaz" });
    expect(mockPrisma.action.update.mock.calls[0][0].data).toMatchObject({ latitude: null, longitude: null });
  });

  it("corrects a past action without changing the date", async () => {
    const res = await put(YESTERDAY, { ...actionBody, date: YESTERDAY, title: "Infostand (korrigiert)" });
    expect(res.status).toBe(200);
  });

  it("does not move an action into the past", async () => {
    const res = await put(TODAY, { ...actionBody, date: YESTERDAY });
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "validation", issues: [{ field: "date", rule: "dateInPast" }] });
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });
});

describe("POST /api/actions/import", () => {
  it("accepts rows for today and rejects yesterday", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.district.findMany.mockResolvedValue([{ id: "district-1", number: 1, name: "Mitte" }]);
    mockPrisma.team.findMany.mockResolvedValue([]);
    const row = { ...actionBody, district: 1 };
    parseSpy.mockResolvedValue([
      { ...row, date: "20.12.2026" },
      { ...row, date: "19.12.2026", title: "Infostand gestern" },
    ]);

    const form = new FormData();
    form.append("file", new File([new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array<number>(18).fill(0)])], "a.xlsx"));
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));

    expect(res.status).toBe(200);
    const { results } = await jsonOf(res);
    expect(results.map((r: { valid: boolean }) => r.valid)).toEqual([true, false]);
    expect(results[1].errors).toContainEqual({ field: "date", rule: "dateInPast" });
  });
});
