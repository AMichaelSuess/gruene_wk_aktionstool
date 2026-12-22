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
import { actionSchema, excelRowSchema } from "@/lib/validators";
import { DESCRIPTION_MAX } from "@/lib/beschreibung";
import { signupConfirmationEmail } from "@/lib/email-templates";
import { htmlToText } from "@/lib/plaintext";
import type { MockRow, MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { actionRow } from "../action-row";
import { apiErrorText } from "@/lib/error-text";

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

const actionBody = {
  title: "Lucky Walk",
  date: "2099-06-01",
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1, 10178 Berlin",
  districtId: "wk-1",
  category: "OTHER" as const,
  contactName: "Max Muster",
  contactEmail: "max@test.de",
  contactPhone: "0171234567",
};

describe("aktionSchema: Beschreibung", () => {
  const parse = (description: unknown) => actionSchema.safeParse({ ...actionBody, description });

  it("ist optional", () => {
    const result = actionSchema.safeParse(actionBody);
    expect(result.success).toBe(true);
    expect(result.data?.description).toBeUndefined();
  });

  it("speichert ein leeres Feld als null", () => {
    expect(parse("").data?.description).toBeNull();
    expect(parse("  \n ").data?.description).toBeNull();
    expect(parse(null).data?.description).toBeNull();
  });

  it("behält Zeilenumbrüche und vereinheitlicht sie", () => {
    expect(parse("  Klatschen\r\nFragen stellen\rFotos machen  ").data?.description).toBe(
      "Klatschen\nFragen stellen\nFotos machen"
    );
  });

  it(`erlaubt höchstens ${DESCRIPTION_MAX} Zeichen`, () => {
    expect(parse("a".repeat(DESCRIPTION_MAX)).success).toBe(true);
    const tooLong = parse("a".repeat(DESCRIPTION_MAX + 1));
    expect(tooLong.success).toBe(false);
    expect(tooLong.error?.issues[0].message).toBe("tooLong");
  });

  it("lehnt andere Steuerzeichen ab", () => {
    expect(parse("Text\u0007mit Klingel").success).toBe(false);
    expect(parse("Text\u0000").success).toBe(false);
  });

  it("gilt genauso für den Excel-Import", () => {
    const row = { ...actionBody, date: "01.06.2099", district: 1 };
    expect(excelRowSchema.safeParse(row).success).toBe(true);
    expect(excelRowSchema.safeParse({ ...row, description: "Zeile 1\r\nZeile 2" }).data?.description).toBe(
      "Zeile 1\nZeile 2"
    );
    expect(excelRowSchema.safeParse({ ...row, description: "a".repeat(DESCRIPTION_MAX + 1) }).success).toBe(false);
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
    const res = await post({ ...actionBody, description: "Wir laufen los und klingeln." });
    expect(res.status).toBe(201);
    expect(mockPrisma.action.create.mock.calls[0][0].data.description).toBe("Wir laufen los und klingeln.");
  });

  it("speichert ohne Beschreibung null", async () => {
    await post(actionBody);
    expect(mockPrisma.action.create.mock.calls[0][0].data.description).toBeNull();
  });

  it("lehnt eine zu lange Beschreibung mit deutscher Meldung ab", async () => {
    const res = await post({ ...actionBody, description: "a".repeat(DESCRIPTION_MAX + 1) });
    expect(res.status).toBe(400);
    const body = await jsonOf(res);
    expect(body).toMatchObject({ code: "validation", issues: [{ field: "description", rule: "tooLong", limit: DESCRIPTION_MAX }] });
    expect(apiErrorText(body, "")).toBe(`Beschreibung darf höchstens ${DESCRIPTION_MAX} Zeichen lang sein`);
    expect(mockPrisma.action.create).not.toHaveBeenCalled();
  });
});

describe("PUT /api/actions/[id]: Beschreibung", () => {
  const existing = {
    id: "aktion-1",
    ...actionRow(actionBody),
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
    const res = await put({ ...actionBody, description: "Neue Beschreibung" });
    expect(res.status).toBe(200);
    const { data } = mockPrisma.action.update.mock.calls[0][0];
    expect(data.description).toBe("Neue Beschreibung");
    expect(data.status).toBe("ACTIVE");
    const { sendEmail } = await import("@/lib/email");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("löscht die Beschreibung bei leerem Feld", async () => {
    await put({ ...actionBody, description: "" });
    expect(mockPrisma.action.update.mock.calls[0][0].data.description).toBeNull();
  });

  it("lässt die Beschreibung unverändert, wenn das Feld fehlt", async () => {
    await put(actionBody);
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
      { "Titel": "Wahlforum", "Beschreibung": "Klatschen\nFragen stellen" },
      { "Titel": "Lucky Walk", "Beschreibung": { richText: [{ text: "Wir " }, { font: { bold: true }, text: "laufen" }] } },
      { "Titel": "Infostand", "Beschreibung": null },
    ]);
    const rows = await parseExcelFile(buffer);
    expect(rows.map((r) => r.description)).toEqual(["Klatschen\nFragen stellen", "Wir laufen", undefined]);
  });

  it("die Vorlage enthält die Spalte", async () => {
    const { createTemplateExcel, parseExcelFile } = await import("@/lib/excel");
    const buffer = await createTemplateExcel();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const headers = workbook.worksheets[0].getRow(1).values as unknown[];
    expect(headers).toContain("Beschreibung");
    // Vorlage bleibt importierbar: die leere Beispiel-Beschreibung ist gültig
    const [row] = await parseExcelFile(new Uint8Array(buffer).buffer);
    expect(excelRowSchema.safeParse({ ...row, district: 1 }).success).toBe(true);
  });

  it("der Import speichert die bereinigte Beschreibung", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.district.findMany.mockResolvedValue([{ id: "wk-1", number: 1, name: "Mitte" }]);
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.action.findFirst.mockResolvedValue(null);
    mockPrisma.action.create.mockResolvedValue({});
    const row = { ...actionBody, date: "01.06.2099", district: 1 };
    parseSpy.mockResolvedValue([
      { ...row, description: "  Zeile 1\r\nZeile 2 " },
      { ...row, title: "Infostand", description: "" },
    ]);

    const form = new FormData();
    form.append("file", new File([new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Array<number>(18).fill(0)])], "a.xlsx"));
    form.append("import", "true");
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));

    expect(res.status).toBe(200);
    const saved = mockPrisma.action.create.mock.calls.map((c) => c[0].data.description);
    expect(saved).toEqual(["Zeile 1\nZeile 2", null]);
  });
});

describe("Bestätigungsmail: Beschreibung", () => {
  const action = {
    title: "Wahlforum",
    date: new Date("2099-06-01"),
    startTime: "18:00",
    endTime: "20:00",
    address: "Markt 1",
    contactName: "Lara",
    contactEmail: "lara@example.org",
    contactPhone: "0341 123456",
  };

  it("zeigt die Beschreibung maskiert und mit Zeilenumbrüchen", () => {
    const { html } = signupConfirmationEmail("Erika", "erika@example.org", [
      { ...action, description: "Klatschen\n<b>kluge</b> Fragen stellen" },
    ]);
    expect(html).toContain("Klatschen<br>&lt;b&gt;kluge&lt;/b&gt; Fragen stellen");
    expect(htmlToText(html)).toContain("Klatschen\n<b>kluge</b> Fragen stellen");
  });

  it("lässt den Absatz ohne Beschreibung weg", () => {
    const withText = signupConfirmationEmail("Erika", "erika@example.org", [{ ...action, description: "x" }]).html;
    const withoutText = signupConfirmationEmail("Erika", "erika@example.org", [{ ...action, description: null }]).html;
    expect(withText).toContain("overflow-wrap:anywhere");
    expect(withoutText).not.toContain("overflow-wrap:anywhere");
    expect(withoutText.match(/<p[ >]/g)!.length).toBe(withText.match(/<p[ >]/g)!.length - 1);
  });
});
