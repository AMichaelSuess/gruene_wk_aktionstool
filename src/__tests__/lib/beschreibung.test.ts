/**
 * Optionale Beschreibung einer Aktion
 *
 * Erklärt Aktionen, deren Titel nicht für sich spricht (z. B. "Lucky Walk").
 * Mehrzeiliger reiner Text, höchstens 500 Zeichen, leer = keine Beschreibung.
 * Wird öffentlich angezeigt und steht in Bestätigungs- und Erinnerungsmail.
 * Eine geänderte Beschreibung löst keine Änderungs-Mail aus.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import ExcelJS from "exceljs";
import { mockAuth, createJsonRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "../security/helpers";
import { aktionSchema, excelRowSchema } from "@/lib/validators";
import { BESCHREIBUNG_MAX } from "@/lib/beschreibung";
import { anmeldebestaetigungEmail } from "@/lib/email-templates";
import { htmlToText } from "@/lib/plaintext";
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

const parseSpy = vi.fn<(buffer: ArrayBuffer) => ReturnType<typeof import("@/lib/excel").parseExcelFile> | undefined>();
vi.mock("@/lib/excel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/excel")>();
  return { ...actual, parseExcelFile: (buffer: ArrayBuffer) => parseSpy(buffer) ?? actual.parseExcelFile(buffer) };
});

beforeEach(() => {
  vi.clearAllMocks();
  parseSpy.mockReturnValue(undefined);
});

const aktionBody = {
  titel: "Lucky Walk",
  datum: "2099-06-01",
  startzeit: "10:00",
  endzeit: "12:00",
  adresse: "Alexanderplatz 1, 10178 Berlin",
  wahlkreisId: "wk-1",
  kategorie: "OTHER" as const,
  ansprechpersonName: "Max Muster",
  ansprechpersonEmail: "max@test.de",
  ansprechpersonTelefon: "0171234567",
};

describe("aktionSchema: Beschreibung", () => {
  const parse = (beschreibung: unknown) => aktionSchema.safeParse({ ...aktionBody, beschreibung });

  it("ist optional", () => {
    const result = aktionSchema.safeParse(aktionBody);
    expect(result.success).toBe(true);
    expect(result.data?.beschreibung).toBeUndefined();
  });

  it("speichert ein leeres Feld als null", () => {
    expect(parse("").data?.beschreibung).toBeNull();
    expect(parse("  \n ").data?.beschreibung).toBeNull();
    expect(parse(null).data?.beschreibung).toBeNull();
  });

  it("behält Zeilenumbrüche und vereinheitlicht sie", () => {
    expect(parse("  Klatschen\r\nFragen stellen\rFotos machen  ").data?.beschreibung).toBe(
      "Klatschen\nFragen stellen\nFotos machen"
    );
  });

  it(`erlaubt höchstens ${BESCHREIBUNG_MAX} Zeichen`, () => {
    expect(parse("a".repeat(BESCHREIBUNG_MAX)).success).toBe(true);
    const zuLang = parse("a".repeat(BESCHREIBUNG_MAX + 1));
    expect(zuLang.success).toBe(false);
    expect(zuLang.error?.issues[0].message).toBe(`Beschreibung darf höchstens ${BESCHREIBUNG_MAX} Zeichen lang sein`);
  });

  it("lehnt andere Steuerzeichen ab", () => {
    expect(parse("Text\u0007mit Klingel").success).toBe(false);
    expect(parse("Text\u0000").success).toBe(false);
  });

  it("gilt genauso für den Excel-Import", () => {
    const row = { ...aktionBody, datum: "01.06.2099", wahlkreis: 1 };
    expect(excelRowSchema.safeParse(row).success).toBe(true);
    expect(excelRowSchema.safeParse({ ...row, beschreibung: "Zeile 1\r\nZeile 2" }).data?.beschreibung).toBe(
      "Zeile 1\nZeile 2"
    );
    expect(excelRowSchema.safeParse({ ...row, beschreibung: "a".repeat(BESCHREIBUNG_MAX + 1) }).success).toBe(false);
  });
});

describe("POST /api/actions: Beschreibung", () => {
  beforeEach(() => {
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.action.create.mockResolvedValue({ id: "neu" });
  });

  async function post(body: Record<string, unknown>) {
    await mockAuth(EXPERT_TEAM_A);
    const { POST } = await import("@/app/api/actions/route");
    return POST(createJsonRequest("/api/actions", body));
  }

  it("speichert die Beschreibung", async () => {
    const res = await post({ ...aktionBody, beschreibung: "Wir laufen los und klingeln." });
    expect(res.status).toBe(201);
    expect(mockPrisma.action.create.mock.calls[0][0].data.description).toBe("Wir laufen los und klingeln.");
  });

  it("speichert ohne Beschreibung null", async () => {
    await post(aktionBody);
    expect(mockPrisma.action.create.mock.calls[0][0].data.description).toBeNull();
  });

  it("lehnt eine zu lange Beschreibung mit deutscher Meldung ab", async () => {
    const res = await post({ ...aktionBody, beschreibung: "a".repeat(BESCHREIBUNG_MAX + 1) });
    expect(res.status).toBe(400);
    expect((await jsonOf(res)).error).toContain("Beschreibung darf höchstens");
    expect(mockPrisma.action.create).not.toHaveBeenCalled();
  });
});

describe("PUT /api/actions/[id]: Beschreibung", () => {
  const existing = {
    id: "aktion-1",
    ...actionRow(aktionBody),
    description: "Alte Beschreibung",
    date: new Date("2099-06-01"),
    teams: [{ teamId: "team-1" }],
    status: "ACTIVE",
    createdById: "admin-1",
    signups: [{ email: "erika@example.org", cancelToken: "tok" }],
  } satisfies MockRow<"action">;

  async function put(body: Record<string, unknown>) {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(existing);
    mockPrisma.action.update.mockResolvedValue(existing);
    const { PUT } = await import("@/app/api/actions/[id]/route");
    return PUT(createJsonRequest("/api/actions/aktion-1", body, "PUT"), {
      params: Promise.resolve({ id: "aktion-1" }),
    });
  }

  it("ändert die Beschreibung ohne Änderungs-Mail und ohne Status GEAENDERT", async () => {
    const res = await put({ ...aktionBody, beschreibung: "Neue Beschreibung" });
    expect(res.status).toBe(200);
    const { data } = mockPrisma.action.update.mock.calls[0][0];
    expect(data.description).toBe("Neue Beschreibung");
    expect(data.status).toBe("ACTIVE");
    const { sendEmail } = await import("@/lib/email");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("löscht die Beschreibung bei leerem Feld", async () => {
    await put({ ...aktionBody, beschreibung: "" });
    expect(mockPrisma.action.update.mock.calls[0][0].data.description).toBeNull();
  });

  it("lässt die Beschreibung unverändert, wenn das Feld fehlt", async () => {
    await put(aktionBody);
    expect(mockPrisma.action.update.mock.calls[0][0].data.description).toBeUndefined();
  });
});

describe("Excel: Spalte Beschreibung", () => {
  async function workbookBuffer(rows: Record<string, unknown>[]): Promise<ArrayBuffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Aktionen");
    const headers = Object.keys(rows[0]);
    sheet.addRow(headers);
    for (const row of rows) sheet.addRow(headers.map((h) => row[h]));
    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as ArrayBuffer;
  }

  it("liest mehrzeiligen und teilweise formatierten Text", async () => {
    const { parseExcelFile } = await import("@/lib/excel");
    const buffer = await workbookBuffer([
      { Titel: "Wahlforum", Beschreibung: "Klatschen\nFragen stellen" },
      { Titel: "Lucky Walk", Beschreibung: { richText: [{ text: "Wir " }, { font: { bold: true }, text: "laufen" }] } },
      { Titel: "Infostand", Beschreibung: null },
    ]);
    const rows = await parseExcelFile(buffer);
    expect(rows.map((r) => r.beschreibung)).toEqual(["Klatschen\nFragen stellen", "Wir laufen", undefined]);
  });

  it("die Vorlage enthält die Spalte", async () => {
    const { createVorlageExcel, parseExcelFile } = await import("@/lib/excel");
    const buffer = await createVorlageExcel();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const headers = workbook.worksheets[0].getRow(1).values as unknown[];
    expect(headers).toContain("Beschreibung");
    // Vorlage bleibt importierbar: die leere Beispiel-Beschreibung ist gültig
    const [row] = await parseExcelFile(new Uint8Array(buffer).buffer);
    expect(excelRowSchema.safeParse({ ...row, wahlkreis: 1 }).success).toBe(true);
  });

  it("der Import speichert die bereinigte Beschreibung", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.district.findMany.mockResolvedValue([{ id: "wk-1", number: 1, name: "Mitte" }]);
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.action.findFirst.mockResolvedValue(null);
    mockPrisma.action.create.mockResolvedValue({});
    const zeile = { ...aktionBody, datum: "01.06.2099", wahlkreis: 1 };
    parseSpy.mockResolvedValue([
      { ...zeile, beschreibung: "  Zeile 1\r\nZeile 2 " },
      { ...zeile, titel: "Infostand", beschreibung: "" },
    ]);

    const form = new FormData();
    form.append("file", new File([new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array<number>(18).fill(0)])], "a.xlsx"));
    form.append("import", "true");
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));

    expect(res.status).toBe(200);
    const gespeichert = mockPrisma.action.create.mock.calls.map((c) => c[0].data.description);
    expect(gespeichert).toEqual(["Zeile 1\nZeile 2", null]);
  });
});

describe("Bestätigungsmail: Beschreibung", () => {
  const aktion = {
    titel: "Wahlforum",
    datum: new Date("2099-06-01"),
    startzeit: "18:00",
    endzeit: "20:00",
    adresse: "Markt 1",
    ansprechpersonName: "Lara",
    ansprechpersonEmail: "lara@example.org",
    ansprechpersonTelefon: "0341 123456",
  };

  it("zeigt die Beschreibung maskiert und mit Zeilenumbrüchen", () => {
    const { html } = anmeldebestaetigungEmail("Erika", "erika@example.org", [
      { ...aktion, beschreibung: "Klatschen\n<b>kluge</b> Fragen stellen" },
    ]);
    expect(html).toContain("Klatschen<br>&lt;b&gt;kluge&lt;/b&gt; Fragen stellen");
    expect(htmlToText(html)).toContain("Klatschen\n<b>kluge</b> Fragen stellen");
  });

  it("lässt den Absatz ohne Beschreibung weg", () => {
    const mit = anmeldebestaetigungEmail("Erika", "erika@example.org", [{ ...aktion, beschreibung: "x" }]).html;
    const ohne = anmeldebestaetigungEmail("Erika", "erika@example.org", [{ ...aktion, beschreibung: null }]).html;
    expect(mit).toContain("overflow-wrap:anywhere");
    expect(ohne).not.toContain("overflow-wrap:anywhere");
    expect(ohne.match(/<p[ >]/g)!.length).toBe(mit.match(/<p[ >]/g)!.length - 1);
  });
});
