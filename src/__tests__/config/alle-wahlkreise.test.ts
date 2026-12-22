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
  ALLE_WAHLKREISE_LABEL,
  ALLE_WAHLKREISE_WERT,
  alleWahlkreiseLabel,
  formatWahlkreis,
  formatWahlkreisMitLabel,
  istAlleWahlkreise,
  parseWahlkreisLabels,
  wahlkreisIdFuerApi,
  wahlkreisOptionen,
} from "@/lib/wahlkreis-label";
import { aktionSchema, excelRowSchema } from "@/lib/validators";
import { mockModel } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  aktion: mockModel("aktion", "count", "findMany", "findFirst", "create"),
  anmeldung: mockModel("anmeldung", "count"),
  team: mockModel("team", "count", "findMany"),
  user: mockModel("user", "count"),
  wahlkreis: mockModel("wahlkreis", "findMany"),
  aktionStatistik: mockModel("aktionStatistik", "aggregate", "groupBy", "findMany"),
  aktionStatistikTeam: mockModel("aktionStatistikTeam", "findMany"),
};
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
    expect(alleWahlkreiseLabel(parseWahlkreisLabels(undefined, undefined, undefined))).toBe("Alle Wahlkreise");
    expect(alleWahlkreiseLabel(parseWahlkreisLabels("Stadtbezirk", undefined, undefined))).toBe("Alle Stadtbezirke");
    expect(alleWahlkreiseLabel(parseWahlkreisLabels("Ortsteil", "Ortsteile", undefined))).toBe("Alle Ortsteile");
  });

  it("ersetzt Wahlkreis und Label, wenn eine Aktion keinen Wahlkreis hat", () => {
    expect(formatWahlkreis(null)).toBe(ALLE_WAHLKREISE_LABEL);
    expect(formatWahlkreisMitLabel(null, "Stadtbezirk", false)).toBe(ALLE_WAHLKREISE_LABEL);
  });
});

describe("Auswahlfeld im Formular", () => {
  it("bietet die Wahlkreise und als letzte Option alle Wahlkreise an", () => {
    const optionen = wahlkreisOptionen([{ id: "wk-1", nummer: 1, name: "Mitte" }]);
    expect(optionen.at(-1)).toEqual({ value: ALLE_WAHLKREISE_WERT, label: ALLE_WAHLKREISE_LABEL });
    expect(optionen[0].value).toBe("wk-1");
  });

  it("schickt für alle Wahlkreise null an die API, sonst die ID", () => {
    expect(wahlkreisIdFuerApi(ALLE_WAHLKREISE_WERT)).toBeNull();
    expect(wahlkreisIdFuerApi("wk-1")).toBe("wk-1");
    expect(wahlkreisIdFuerApi("")).toBe("");
  });
});

describe("aktionSchema: Wahlkreis", () => {
  const aktion = {
    titel: "Wahlparty",
    datum: "2099-05-01",
    startzeit: "18:00",
    endzeit: "23:00",
    adresse: "Markt 1, 04109 Leipzig",
    kategorie: "SONSTIGES",
    ansprechpersonName: "Lara",
    ansprechpersonEmail: "lara@example.org",
    ansprechpersonTelefon: "0341 123456",
  };

  it("akzeptiert null (alle Wahlkreise) und eine ID", () => {
    expect(aktionSchema.safeParse({ ...aktion, wahlkreisId: null }).success).toBe(true);
    expect(aktionSchema.safeParse({ ...aktion, wahlkreisId: "wk-1" }).success).toBe(true);
  });

  it("verlangt eine bewusste Auswahl: fehlend oder leer ist ein Fehler", () => {
    expect(aktionSchema.safeParse(aktion).success).toBe(false);
    expect(aktionSchema.safeParse({ ...aktion, wahlkreisId: "" }).success).toBe(false);
  });
});

describe("GET /api/actions: Wahlkreis-Filter", () => {
  it("zeigt bei einem Wahlkreis-Filter auch die Aktionen für alle Wahlkreise", async () => {
    await mockAuth(null);
    mockPrisma.aktion.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?public=true&district=2"));
    const { where } = mockPrisma.aktion.findMany.mock.calls[0][0];
    expect(where?.AND).toEqual([{ OR: [{ wahlkreis: { nummer: { in: [2] } } }, { wahlkreisId: null }] }]);
  });

  it("behält für Experts die Team-Einschränkung (OR) neben dem Filter", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.aktion.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?district=2"));
    const { where } = mockPrisma.aktion.findMany.mock.calls[0][0];
    expect(where?.OR).toBeDefined();
    expect(where?.AND).toHaveLength(1);
  });
});

describe("Excel-Import: Spalte Wahlkreis", () => {
  it("erkennt 'alle' und die angezeigte Bezeichnung", () => {
    expect(istAlleWahlkreise("alle")).toBe(true);
    expect(istAlleWahlkreise("  Alle ")).toBe(true);
    expect(istAlleWahlkreise(ALLE_WAHLKREISE_LABEL.toUpperCase())).toBe(true);
    expect(istAlleWahlkreise("Alle Wahlkreise")).toBe(true);
    expect(istAlleWahlkreise("Mitte")).toBe(false);
    expect(istAlleWahlkreise(1)).toBe(false);
    expect(istAlleWahlkreise(undefined)).toBe(false);
  });

  it("excelRowSchema akzeptiert null, aber keinen fehlenden Wahlkreis", () => {
    const row = {
      titel: "Wahlparty",
      datum: "01.05.2099",
      startzeit: "18:00",
      endzeit: "23:00",
      adresse: "Markt 1",
      kategorie: "SONSTIGES",
      ansprechpersonName: "Lara",
      ansprechpersonEmail: "lara@example.org",
      ansprechpersonTelefon: "0341 123456",
    };
    expect(excelRowSchema.safeParse({ ...row, wahlkreis: null }).success).toBe(true);
    expect(excelRowSchema.safeParse({ ...row, wahlkreis: undefined }).success).toBe(false);
  });

  it("legt eine Zeile mit 'alle' ohne Wahlkreis an", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.wahlkreis.findMany.mockResolvedValue([{ id: "wk-1", nummer: 1, name: "Mitte" }]);
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.aktion.findFirst.mockResolvedValue(null);
    mockPrisma.aktion.create.mockResolvedValue({});
    const zeile = {
      titel: "Wahlparty",
      datum: "01.05.2099",
      startzeit: "18:00",
      endzeit: "23:00",
      adresse: "Markt 1",
      kategorie: "SONSTIGES",
      ansprechpersonName: "Lara",
      ansprechpersonEmail: "lara@example.org",
      ansprechpersonTelefon: "0341 123456",
    };
    parseSpy.mockResolvedValue([
      { ...zeile, wahlkreis: "alle" },
      { ...zeile, titel: "Infostand", wahlkreis: 1 },
    ]);

    const form = new FormData();
    form.append("file", new File([new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array<number>(18).fill(0)])], "a.xlsx"));
    form.append("import", "true");
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));

    expect(res.status).toBe(200);
    expect((await jsonOf(res)).created).toBe(2);
    const angelegt = mockPrisma.aktion.create.mock.calls.map((c) => c[0].data.wahlkreisId);
    expect(angelegt).toEqual([null, "wk-1"]);
  });
});

describe("Statistik: Anmeldungen nach Wahlkreis", () => {
  beforeEach(() => {
    mockPrisma.aktion.count.mockResolvedValue(0);
    mockPrisma.team.count.mockResolvedValue(0);
    mockPrisma.user.count.mockResolvedValue(0);
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.aktion.findMany.mockResolvedValue([]);
    mockPrisma.aktionStatistik.aggregate.mockResolvedValue({ _sum: { anmeldungenCount: 0 } });
    mockPrisma.aktionStatistik.findMany.mockResolvedValue([]);
    mockPrisma.aktionStatistikTeam.findMany.mockResolvedValue([]);
    mockPrisma.wahlkreis.findMany.mockResolvedValue([
      { id: "wk-1", nummer: 1, name: "Mitte", aktionen: [{ _count: { anmeldungen: 3 } }] },
    ]);
  });

  it("zählt Aktionen für alle Wahlkreise in einer eigenen Zeile (live + archiviert)", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.anmeldung.count.mockImplementation(async (args) =>
      args?.where?.aktion && "wahlkreisId" in args.where.aktion ? 4 : 0
    );
    mockPrisma.aktionStatistik.groupBy.mockResolvedValue([{ wahlkreisId: null, _sum: { anmeldungenCount: 2 } }]);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.anmeldungenByWahlkreis).toEqual([
      { wahlkreis: "Mitte", nummer: 1, count: 3 },
      { wahlkreis: ALLE_WAHLKREISE_LABEL, nummer: null, count: 6 },
    ]);
  });

  it("lässt die Zeile weg, solange es dort keine Anmeldungen gibt", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.anmeldung.count.mockResolvedValue(0);
    mockPrisma.aktionStatistik.groupBy.mockResolvedValue([]);
    const { GET } = await import("@/app/api/statistics/route");
    const data = await jsonOf(await GET());

    expect(data.anmeldungenByWahlkreis).toEqual([{ wahlkreis: "Mitte", nummer: 1, count: 3 }]);
  });
});
