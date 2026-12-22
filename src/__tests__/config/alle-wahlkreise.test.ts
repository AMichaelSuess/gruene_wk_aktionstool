/**
 * Aktionen für alle Wahlkreise ("Alle Stadtbezirke")
 *
 * Eine Aktion ohne Wahlkreis (z. B. zentrale Wahlparty, Termine für die ganze
 * Mitgliedschaft) gilt für alle Gebiete: Sie erscheint bei jedem
 * Wahlkreis-Filter, wird als "Alle Wahlkreise" bzw. "Alle Stadtbezirke"
 * angezeigt, kann per Excel mit "alle" importiert werden und hat in der
 * Statistik eine eigene Zeile.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, ADMIN_SESSION, EXPERT_TEAM_A } from "../security/helpers";
import {
  ALL_DISTRICTS_LABEL,
  ALL_DISTRICTS_VALUE,
  allDistrictsLabel,
  formatDistrict,
  formatDistrictWithLabel,
  isAllDistricts,
  parseDistrictLabels,
  districtIdForApi,
  districtOptions,
} from "@/lib/wahlkreis-label";
import { actionSchema, excelRowSchema } from "@/lib/validators";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "count", "findMany", "findFirst", "create"),
  signup: mockModel("signup", "count"),
  team: mockModel("team", "count", "findMany"),
  user: mockModel("user", "count"),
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

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Bezeichnung", () => {
  it("leitet sich aus der Mehrzahl ab", () => {
    expect(allDistrictsLabel(parseDistrictLabels(undefined, undefined, undefined))).toBe("Alle Wahlkreise");
    expect(allDistrictsLabel(parseDistrictLabels("Stadtbezirk", undefined, undefined))).toBe("Alle Stadtbezirke");
    expect(allDistrictsLabel(parseDistrictLabels("Ortsteil", "Ortsteile", undefined))).toBe("Alle Ortsteile");
  });

  it("ersetzt Wahlkreis und Label, wenn eine Aktion keinen Wahlkreis hat", () => {
    expect(formatDistrict(null)).toBe(ALL_DISTRICTS_LABEL);
    expect(formatDistrictWithLabel(null, "Stadtbezirk", false)).toBe(ALL_DISTRICTS_LABEL);
  });
});

describe("Auswahlfeld im Formular", () => {
  it("bietet die Wahlkreise und als letzte Option alle Wahlkreise an", () => {
    const optionen = districtOptions([{ id: "wk-1", number: 1, name: "Mitte" }]);
    expect(optionen.at(-1)).toEqual({ value: ALL_DISTRICTS_VALUE, label: ALL_DISTRICTS_LABEL });
    expect(optionen[0].value).toBe("wk-1");
  });

  it("schickt für alle Wahlkreise null an die API, sonst die ID", () => {
    expect(districtIdForApi(ALL_DISTRICTS_VALUE)).toBeNull();
    expect(districtIdForApi("wk-1")).toBe("wk-1");
    expect(districtIdForApi("")).toBe("");
  });
});

describe("aktionSchema: Wahlkreis", () => {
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

  it("akzeptiert null (alle Wahlkreise) und eine ID", () => {
    expect(actionSchema.safeParse({ ...action, districtId: null }).success).toBe(true);
    expect(actionSchema.safeParse({ ...action, districtId: "wk-1" }).success).toBe(true);
  });

  it("verlangt eine bewusste Auswahl: fehlend oder leer ist ein Fehler", () => {
    expect(actionSchema.safeParse(action).success).toBe(false);
    expect(actionSchema.safeParse({ ...action, districtId: "" }).success).toBe(false);
  });
});

describe("GET /api/actions: Wahlkreis-Filter", () => {
  it("zeigt bei einem Wahlkreis-Filter auch die Aktionen für alle Wahlkreise", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?public=true&district=2"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where?.AND).toEqual([{ OR: [{ district: { number: { in: [2] } } }, { districtId: null }] }]);
  });

  it("behält für Experts die Team-Einschränkung (OR) neben dem Filter", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?district=2"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where?.OR).toBeDefined();
    expect(where?.AND).toHaveLength(1);
  });
});

describe("Excel-Import: Spalte Wahlkreis", () => {
  it("erkennt 'alle' und die angezeigte Bezeichnung", () => {
    expect(isAllDistricts("alle")).toBe(true);
    expect(isAllDistricts("  Alle ")).toBe(true);
    expect(isAllDistricts(ALL_DISTRICTS_LABEL.toUpperCase())).toBe(true);
    expect(isAllDistricts("Alle Wahlkreise")).toBe(true);
    expect(isAllDistricts("Mitte")).toBe(false);
    expect(isAllDistricts(1)).toBe(false);
    expect(isAllDistricts(undefined)).toBe(false);
  });

  it("excelRowSchema akzeptiert null, aber keinen fehlenden Wahlkreis", () => {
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

  it("legt eine Zeile mit 'alle' ohne Wahlkreis an", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.district.findMany.mockResolvedValue([{ id: "wk-1", number: 1, name: "Mitte" }]);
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
    expect(created).toEqual([null, "wk-1"]);
  });
});

describe("Statistik: Anmeldungen nach Wahlkreis", () => {
  beforeEach(() => {
    mockPrisma.action.count.mockResolvedValue(0);
    mockPrisma.team.count.mockResolvedValue(0);
    mockPrisma.user.count.mockResolvedValue(0);
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.action.findMany.mockResolvedValue([]);
    mockPrisma.actionStatistic.aggregate.mockResolvedValue({ _sum: { signupCount: 0 } });
    mockPrisma.actionStatistic.findMany.mockResolvedValue([]);
    mockPrisma.actionStatisticTeam.findMany.mockResolvedValue([]);
    mockPrisma.district.findMany.mockResolvedValue([
      { id: "wk-1", number: 1, name: "Mitte", actions: [{ _count: { signups: 3 } }] },
    ]);
  });

  it("zählt Aktionen für alle Wahlkreise in einer eigenen Zeile (live + archiviert)", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.signup.count.mockImplementation(async (args) =>
      args?.where?.action && "districtId" in args.where.action ? 4 : 0
    );
    mockPrisma.actionStatistic.groupBy.mockResolvedValue([{ districtId: null, _sum: { signupCount: 2 } }]);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.signupsByDistrict).toEqual([
      { district: "Mitte", number: 1, count: 3 },
      { district: ALL_DISTRICTS_LABEL, number: null, count: 6 },
    ]);
  });

  it("lässt die Zeile weg, solange es dort keine Anmeldungen gibt", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.signup.count.mockResolvedValue(0);
    mockPrisma.actionStatistic.groupBy.mockResolvedValue([]);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.signupsByDistrict).toEqual([{ district: "Mitte", number: 1, count: 3 }]);
  });
});
