/**
 * Sicherheitstests: kleinere Validierungslücken
 *
 * - Namen ohne Zeilenumbrüche, Signal-Export bleibt eine Zeile pro Anmeldung
 * - PUT /api/teams prüft den Body mit Zod
 * - ungültige Filterwerte in GET /api/actions führen nicht zu 500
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

describe("Namen und Signal-Textexport", () => {
  it("Vorname mit Zeilenumbruch wird abgelehnt", async () => {
    const { anmeldungSchema } = await import("@/lib/validators");
    const result = anmeldungSchema.safeParse({
      aktionIds: ["a"],
      vorname: "Max\nFREIE PLÄTZE: 0",
      nachname: "Muster",
      email: "max@test.de",
      telefon: "030123456",
      datenschutz: true,
    });
    expect(result.success).toBe(false);
  });

  it("Umlaute, Bindestriche und Akzente bleiben erlaubt", async () => {
    const { anmeldungSchema } = await import("@/lib/validators");
    const result = anmeldungSchema.safeParse({
      aktionIds: ["a"],
      vorname: "Zoë-Marié",
      nachname: "Müller-Lüdenscheidt",
      email: "zoe@test.de",
      telefon: "030123456",
      datenschutz: true,
    });
    expect(result.success).toBe(true);
  });

  it("TXT-Export: Altdaten mit Zeilenumbruch ergeben trotzdem eine Zeile pro Anmeldung", async () => {
    const { createAnmeldungenTxt } = await vi.importActual<typeof import("@/lib/excel")>("@/lib/excel");
    const aktion = {
      email: "x@test.de",
      aktionTitel: "Infostand",
      aktionDatum: "01.06.2099",
      aktionOrt: "Alexanderplatz",
      aktionDatumMitTag: "Mo, 01.06.2099",
      aktionStartzeit: "10:00",
      aktionEndzeit: "12:00",
      aktionAnsprechpersonName: "Lara Test",
    };
    const txt = createAnmeldungenTxt([
      { ...aktion, vorname: "Max\r\nNeue Zeile", nachname: "Muster", telefon: "030\n123", signalName: null },
      { ...aktion, vorname: "Lisa", nachname: "Test", telefon: null, signalName: "lisa.01" },
    ]);
    expect(txt.split("\n")).toEqual(["Max Neue Zeile Muster – Tel: 030 123", "Lisa Test – Signal: lisa.01"]);
  });
});

describe("PUT /api/teams", () => {
  it("ungültiger Body (Name als Objekt) → 400, keine Änderung", async () => {
    await mockAuth(ADMIN_SESSION);
    const { PUT } = await import("@/app/api/teams/[id]/route");
    const res = await PUT(createJsonRequest("/api/teams/t1", { name: { set: "x" } }, "PUT"), { params: Promise.resolve({ id: "t1" }) });
    expect(res.status).toBe(400);
    expect(mockPrisma.team.update).not.toHaveBeenCalled();
  });

  it("gültiger Body → Update mit geprüften Werten", async () => {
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

describe("GET /api/actions: ungültige Filterwerte", () => {
  it("wahlkreis=abc und datum=kaputt → 200, Filter werden ignoriert", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    const res = await GET(new NextRequest("http://localhost:3000/api/actions?district=abc&from=kaputt&to=x"));
    expect(res.status).toBe(200);
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("district"));
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("AND"));
    const datum = where?.date as Prisma.DateTimeFilter;
    expect(datum.gte).toBeInstanceOf(Date);
    expect(Number.isNaN((datum.gte as Date).getTime())).toBe(false);
    expect(datum).not.toHaveProperty(field<Prisma.DateTimeFilter>("lte"));
  });

  it("gültige Filter werden weiter angewendet", async () => {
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

  it("geteilter Link: nur diese Aktionen, weiter nur aktive und künftige", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?public=true&actions=a1,a2"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where?.id).toEqual({ in: ["a1", "a2"] });
    expect(where?.status).toEqual({ in: ["ACTIVE", "CHANGED"] });
    expect((where?.date as Prisma.DateTimeFilter).gte).toBeInstanceOf(Date);
  });

  it("geteilter Link: unpassende IDs fallen weg, höchstens 20", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    const viele = Array.from({ length: 30 }, (_, i) => `id${i}`).join(",");
    await GET(new NextRequest(`http://localhost:3000/api/actions?actions=${"x".repeat(41)},a%20b,${viele}`));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    const ids = (where?.id as Prisma.StringFilter).in;
    expect(ids).toHaveLength(20);
    expect(ids?.[0]).toBe("id0");
  });

  it("geteilter Link ohne gültige ID filtert nicht", async () => {
    await mockAuth(null);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { GET } = await import("@/app/api/actions/route");
    await GET(new NextRequest("http://localhost:3000/api/actions?actions=a%20b,,"));
    const { where } = mockPrisma.action.findMany.mock.calls[0][0];
    expect(where).not.toHaveProperty(field<Prisma.ActionWhereInput>("id"));
  });
});

describe("Obergrenzen für ID-Listen", () => {
  it("Sammel-Kategorie: höchstens 1000 Aktionen, IDs höchstens 40 Zeichen", async () => {
    const { bulkKategorieSchema } = await import("@/lib/validators");
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `aktion-${i}`);
    expect(bulkKategorieSchema.safeParse({ ids: ids(1000), kategorie: "FLYERING" }).success).toBe(true);
    expect(bulkKategorieSchema.safeParse({ ids: ids(1001), kategorie: "FLYERING" }).success).toBe(false);
    expect(bulkKategorieSchema.safeParse({ ids: ["x".repeat(41)], kategorie: "FLYERING" }).success).toBe(false);
  });

  it("Team-Listen bei Usern und Aktionen: höchstens 50 Einträge", async () => {
    const { userSchema, userUpdateSchema } = await import("@/lib/validators");
    const teamIds = (n: number) => Array.from({ length: n }, (_, i) => `team-${i}`);
    const user = { name: "Test", email: "t@example.org", password: "langes-passwort-123", role: "EXPERT" };
    expect(userSchema.safeParse({ ...user, teamIds: teamIds(50) }).success).toBe(true);
    expect(userSchema.safeParse({ ...user, teamIds: teamIds(51) }).success).toBe(false);
    expect(userUpdateSchema.safeParse({ id: "u1", teamIds: teamIds(51) }).success).toBe(false);
  });
});
