/**
 * Welches Datum eine Aktion haben darf
 *
 * Anlegen und Import: ab heute, damit auch kurzfristige Aktionen eingetragen
 * werden koennen. Bearbeiten: das bisherige Datum bleibt immer erlaubt, auch am
 * Aktionstag und danach (Treffpunkt aendert sich, Tippfehler nachtraeglich
 * korrigieren); nur ein neues Datum darf nicht in der Vergangenheit liegen.
 * "Heute" ist der Tag in Berlin, nicht in UTC, wo der Server laeuft.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mockAuth, createJsonRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "../security/helpers";
import { aktionSchema, aktionUpdateSchema, DATUM_VERGANGEN_FEHLER } from "@/lib/validators";
import { heuteInBerlin } from "@/lib/aktion-zeit";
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
    district: mockModel("district", "findMany"),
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

// 20.12.2026, 00:30 Uhr in Berlin (MEZ = UTC+1); in UTC ist noch der 19.
const JETZT = new Date("2026-12-19T23:30:00Z");
const HEUTE = "2026-12-20";
const GESTERN = "2026-12-19";

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(JETZT);
});

afterEach(() => {
  vi.useRealTimers();
});

const aktionBody = {
  titel: "Infostand",
  datum: HEUTE,
  startzeit: "10:00",
  endzeit: "12:00",
  adresse: "Alexanderplatz 1, 10178 Berlin",
  wahlkreisId: "wk-1",
  kategorie: "OTHER" as const,
  ansprechpersonName: "Max Muster",
  ansprechpersonEmail: "max@test.de",
  ansprechpersonTelefon: "0171234567",
};

describe("heuteInBerlin", () => {
  it("wechselt den Tag um Mitternacht Berliner Zeit, nicht UTC", () => {
    expect(heuteInBerlin(new Date("2026-12-19T22:59:00Z"))).toBe("2026-12-19");
    expect(heuteInBerlin(new Date("2026-12-19T23:00:00Z"))).toBe("2026-12-20");
  });

  it("beachtet die Sommerzeit (UTC+2)", () => {
    expect(heuteInBerlin(new Date("2026-07-01T21:59:00Z"))).toBe("2026-07-01");
    expect(heuteInBerlin(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
  });
});

describe("aktionSchema (Anlegen)", () => {
  it("erlaubt eine Aktion für heute", () => {
    expect(aktionSchema.safeParse(aktionBody).success).toBe(true);
  });

  it("lehnt gestern ab, auch wenn in UTC noch gestern ist", () => {
    const result = aktionSchema.safeParse({ ...aktionBody, datum: GESTERN });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(DATUM_VERGANGEN_FEHLER);
    expect(result.error?.issues[0].path).toEqual(["datum"]);
  });
});

describe("aktionUpdateSchema (Bearbeiten)", () => {
  it("lässt das bisherige Datum stehen, auch wenn es heute ist", () => {
    expect(aktionUpdateSchema(HEUTE).safeParse(aktionBody).success).toBe(true);
  });

  it("lässt das bisherige Datum stehen, auch wenn es schon vorbei ist", () => {
    expect(aktionUpdateSchema("2026-12-01").safeParse({ ...aktionBody, datum: "2026-12-01" }).success).toBe(true);
  });

  it("erlaubt, eine Aktion auf heute zu verschieben", () => {
    expect(aktionUpdateSchema("2026-12-24").safeParse(aktionBody).success).toBe(true);
  });

  it("lehnt ein neues Datum in der Vergangenheit ab", () => {
    const result = aktionUpdateSchema(HEUTE).safeParse({ ...aktionBody, datum: GESTERN });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(DATUM_VERGANGEN_FEHLER);
  });
});

describe("POST /api/actions", () => {
  it("legt eine Aktion für heute an", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.action.create.mockResolvedValue({ id: "neu" });
    const { POST } = await import("@/app/api/actions/route");

    const res = await POST(createJsonRequest("/api/actions", aktionBody));

    expect(res.status).toBe(201);
    expect(mockPrisma.action.create).toHaveBeenCalled();
  });
});

describe("PUT /api/actions/[id]", () => {
  async function put(bisherigesDatum: string, body: Record<string, unknown>) {
    const existing = {
      id: "aktion-1",
      ...actionRow(aktionBody),
      date: new Date(bisherigesDatum),
      teams: [{ teamId: "team-1" }],
      status: "ACTIVE",
      createdById: "admin-1",
      signups: [],
    } satisfies MockRow<"action">;
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(existing);
    mockPrisma.action.update.mockResolvedValue(existing);
    const { PUT } = await import("@/app/api/actions/[id]/route");
    return PUT(createJsonRequest("/api/actions/aktion-1", body, "PUT"), {
      params: Promise.resolve({ id: "aktion-1" }),
    });
  }

  it("ändert am Aktionstag den Treffpunkt", async () => {
    const res = await put(HEUTE, { ...aktionBody, adresse: "Rosenthaler Platz, 10119 Berlin" });
    expect(res.status).toBe(200);
    expect(mockPrisma.action.update.mock.calls[0][0].data.address).toBe("Rosenthaler Platz, 10119 Berlin");
  });

  it("korrigiert eine vergangene Aktion, ohne das Datum zu ändern", async () => {
    const res = await put(GESTERN, { ...aktionBody, datum: GESTERN, titel: "Infostand (korrigiert)" });
    expect(res.status).toBe(200);
  });

  it("verschiebt keine Aktion in die Vergangenheit", async () => {
    const res = await put(HEUTE, { ...aktionBody, datum: GESTERN });
    expect(res.status).toBe(400);
    expect((await jsonOf(res)).error).toBe(DATUM_VERGANGEN_FEHLER);
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });
});

describe("POST /api/actions/import", () => {
  it("nimmt Zeilen für heute an und lehnt gestern ab", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.district.findMany.mockResolvedValue([{ id: "wk-1", number: 1, name: "Mitte" }]);
    mockPrisma.team.findMany.mockResolvedValue([]);
    const zeile = { ...aktionBody, wahlkreis: 1 };
    parseSpy.mockResolvedValue([
      { ...zeile, datum: "20.12.2026" },
      { ...zeile, datum: "19.12.2026", titel: "Infostand gestern" },
    ]);

    const form = new FormData();
    form.append("file", new File([new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array<number>(18).fill(0)])], "a.xlsx"));
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));

    expect(res.status).toBe(200);
    const { results } = await jsonOf(res);
    expect(results.map((r: { valid: boolean }) => r.valid)).toEqual([true, false]);
    expect(results[1].errors).toContain(DATUM_VERGANGEN_FEHLER);
  });
});
