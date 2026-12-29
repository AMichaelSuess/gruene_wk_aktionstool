/**
 * Actions for all districts ("Alle Stadtbezirke")
 *
 * An action without a district (e.g. a central election party, events for
 * the whole membership) applies to every area: it shows up under every
 * district filter, is shown as "Alle Wahlkreise" or "Alle Stadtbezirke",
 * can be imported from Excel with "alle" and has its own row in the
 * statistics.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BERLIN_MITTE, LEIPZIG } from "../chapter-fixtures";
import { mockAuth, ADMIN_SESSION, EXPERT_TEAM_A } from "../security/helpers";
import {
  ALL_DISTRICTS_VALUE,
  districtIdForApi,
  labels,
} from "@/lib/labels";
import { isAllDistricts } from "@/lib/district-match";
import { translator } from "@/i18n/messages";
import { actionSchema, excelRowSchema } from "@/lib/validators";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "count", "findMany", "findFirst", "create"),
  signup: mockModel("signup", "count"),
  team: mockModel("team", "count", "findMany"),
  membership: mockModel("membership", "count"),
  district: mockModel("district", "findMany"),
  actionStatistic: mockModel("actionStatistic", "aggregate", "groupBy", "findMany"),
  actionStatisticTeam: mockModel("actionStatisticTeam", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn(async () => null) }));

const parseSpy = vi.fn<typeof import("@/lib/excel").parseExcelFile>();
vi.mock("@/lib/excel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/excel")>();
  return { ...actual, parseExcelFile: (buffer: ArrayBuffer) => parseSpy(buffer) };
});

const berlin = labels(translator("de"), BERLIN_MITTE);
const leipzig = labels(translator("de"), LEIPZIG);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("label", () => {
  it("depends on the district type of the chapter", () => {
    expect(berlin.districtWords.all).toBe("Alle Wahlkreise");
    expect(leipzig.districtWords.all).toBe("Alle Stadtbezirke");
  });

  it("replaces district and label when an action has no district", () => {
    expect(berlin.formatDistrict(null)).toBe("Alle Wahlkreise");
    expect(leipzig.formatDistrictWithLabel(null)).toBe("Alle Stadtbezirke");
  });
});

describe("select in the form", () => {
  it("offers the districts and, as the last option, all districts", () => {
    const optionen = berlin.districtOptions([{ id: "district-1", number: 1, name: "Mitte" }]);
    expect(optionen.at(-1)).toEqual({ value: ALL_DISTRICTS_VALUE, label: "Alle Wahlkreise" });
    expect(optionen[0].value).toBe("district-1");
  });

  it("sends null to the API for all districts, otherwise the ID", () => {
    expect(districtIdForApi(ALL_DISTRICTS_VALUE)).toBeNull();
    expect(districtIdForApi("district-1")).toBe("district-1");
    expect(districtIdForApi("")).toBe("");
  });
});

describe("actionSchema: district", () => {
  const action = {
    title: "Wahlparty",
    date: "2099-05-01",
    startTime: "18:00",
    endTime: "23:00",
    address: "Markt 1, 04109 Leipzig",
    category: "OTHER",
    contactName: "Lara",
    contactEmail: "lara@example.org",
    contactPhone: "0341 123456",
  };

  it("accepts null (all districts) and an ID", () => {
    expect(actionSchema.safeParse({ ...action, districtId: null }).success).toBe(true);
    expect(actionSchema.safeParse({ ...action, districtId: "district-1" }).success).toBe(true);
  });

  it("requires a deliberate choice: missing or empty is an error", () => {
    expect(actionSchema.safeParse(action).success).toBe(false);
    expect(actionSchema.safeParse({ ...action, districtId: "" }).success).toBe(false);
  });
});

describe("GET /api/actions: district filter", () => {
  it("with a district filter, also shows the actions for all districts", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?public=true&district=2"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where?.AND).toEqual([{ OR: [{ district: { number: { in: [2] } } }, { districtId: null }] }]);
  });

  it("keeps the team restriction (OR) for experts next to the filter", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?district=2"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where?.OR).toBeDefined();
    expect(where?.AND).toHaveLength(1);
  });
});

describe("Excel import: district column", () => {
  it("recognizes 'alle' and the displayed label", () => {
    expect(isAllDistricts("alle")).toBe(true);
    expect(isAllDistricts("  Alle ")).toBe(true);
    expect(isAllDistricts("ALLE STADTBEZIRKE")).toBe(true);
    expect(isAllDistricts("Alle Wahlkreise")).toBe(true);
    expect(isAllDistricts("All city districts")).toBe(true);
    expect(isAllDistricts("Mitte")).toBe(false);
    expect(isAllDistricts(1)).toBe(false);
    expect(isAllDistricts(undefined)).toBe(false);
  });

  it("excelRowSchema accepts null, but not a missing district", () => {
    const row = {
      title: "Wahlparty",
      date: "01.05.2099",
      startTime: "18:00",
      endTime: "23:00",
      address: "Markt 1",
      category: "OTHER",
      contactName: "Lara",
      contactEmail: "lara@example.org",
      contactPhone: "0341 123456",
    };
    expect(excelRowSchema.safeParse({ ...row, district: null }).success).toBe(true);
    expect(excelRowSchema.safeParse({ ...row, district: undefined }).success).toBe(false);
  });

  it("creates a row with 'alle' without a district", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.district.findMany.mockResolvedValue([{ id: "district-1", number: 1, name: "Mitte" }]);
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.action.findFirst.mockResolvedValue(null);
    mockPrisma.action.create.mockResolvedValue({});
    const row = {
      title: "Wahlparty",
      date: "01.05.2099",
      startTime: "18:00",
      endTime: "23:00",
      address: "Markt 1",
      category: "OTHER",
      contactName: "Lara",
      contactEmail: "lara@example.org",
      contactPhone: "0341 123456",
    };
    parseSpy.mockResolvedValue([
      { ...row, district: "alle" },
      { ...row, title: "Infostand", district: 1 },
    ]);

    const form = new FormData();
    form.append("file", new File([new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array<number>(18).fill(0)])], "a.xlsx"));
    form.append("import", "true");
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));

    expect(res.status).toBe(200);
    expect((await jsonOf(res)).created).toBe(2);
    const created = mockPrisma.action.create.mock.calls.map((c) => c[0].data.districtId);
    expect(created).toEqual([null, "district-1"]);
  });
});

describe("statistics: signups by district", () => {
  beforeEach(() => {
    mockPrisma.action.count.mockResolvedValue(0);
    mockPrisma.team.count.mockResolvedValue(0);
    mockPrisma.membership.count.mockResolvedValue(0);
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.action.findMany.mockResolvedValue([]);
    mockPrisma.actionStatistic.aggregate.mockResolvedValue({ _sum: { signupCount: 0 } });
    mockPrisma.actionStatistic.findMany.mockResolvedValue([]);
    mockPrisma.actionStatisticTeam.findMany.mockResolvedValue([]);
    mockPrisma.district.findMany.mockResolvedValue([
      { id: "district-1", number: 1, name: "Mitte", actions: [{ _count: { signups: 3 } }] },
    ]);
  });

  it("counts actions for all districts in a row of their own (live + archived)", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.signup.count.mockImplementation(async (args) =>
      args?.where?.action && "districtId" in args.where.action ? 4 : 0
    );
    mockPrisma.actionStatistic.groupBy.mockResolvedValue([{ districtId: null, _sum: { signupCount: 2 } }]);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.signupsByDistrict).toEqual([
      { district: "Mitte", number: 1, count: 3 },
      // The page names it in its language
      { district: null, number: null, count: 6 },
    ]);
  });

  it("leaves the row out as long as it has no signups", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.signup.count.mockResolvedValue(0);
    mockPrisma.actionStatistic.groupBy.mockResolvedValue([]);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.signupsByDistrict).toEqual([{ district: "Mitte", number: 1, count: 3 }]);
  });
});
