/**
 * Optional description of an action
 *
 * Explains actions whose title doesn't speak for itself (e.g. "Lucky Walk").
 * Multi-line plain text, at most 500 characters, empty = no description.
 * Shown publicly and included in the confirmation and reminder emails.
 * A changed description does not trigger a change email.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BERLIN_MITTE } from "../chapter-fixtures";
import ExcelJS from "exceljs";
import { mockAuth, createJsonRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "../security/helpers";
import { actionSchema, excelRowSchema } from "@/lib/validators";
import { DESCRIPTION_MAX } from "@/lib/description";
import { signupConfirmationEmail } from "@/lib/email-templates";
import { htmlToText } from "@/lib/plaintext";
import type { MockRow, MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { actionRow } from "../action-row";
import { translator } from "@/i18n/messages";
import { errorTexts } from "@/lib/error-text";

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

const parseSpy = vi.fn<(buffer: ArrayBuffer) => ReturnType<typeof import("@/lib/excel").parseExcelFile> | undefined>();
vi.mock("@/lib/excel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/excel")>();
  return { ...actual, parseExcelFile: (buffer: ArrayBuffer) => parseSpy(buffer) ?? actual.parseExcelFile(buffer) };
});

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.district.count.mockResolvedValue(1);
  parseSpy.mockReturnValue(undefined);
});

const actionBody = {
  title: "Lucky Walk",
  date: "2099-06-01",
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1, 10178 Berlin",
  districtId: "district-1",
  category: "OTHER" as const,
  contactName: "Max Muster",
  contactEmail: "max@test.de",
  contactPhone: "0171234567",
};

describe("actionSchema: description", () => {
  const parse = (description: unknown) => actionSchema.safeParse({ ...actionBody, description });

  it("is optional", () => {
    const result = actionSchema.safeParse(actionBody);
    expect(result.success).toBe(true);
    expect(result.data?.description).toBeUndefined();
  });

  it("stores an empty field as null", () => {
    expect(parse("").data?.description).toBeNull();
    expect(parse("  \n ").data?.description).toBeNull();
    expect(parse(null).data?.description).toBeNull();
  });

  it("keeps line breaks and normalizes them", () => {
    expect(parse("  Klatschen\r\nFragen stellen\rFotos machen  ").data?.description).toBe(
      "Klatschen\nFragen stellen\nFotos machen"
    );
  });

  it(`allows at most ${DESCRIPTION_MAX} characters`, () => {
    expect(parse("a".repeat(DESCRIPTION_MAX)).success).toBe(true);
    const tooLong = parse("a".repeat(DESCRIPTION_MAX + 1));
    expect(tooLong.success).toBe(false);
    expect(tooLong.error?.issues[0].message).toBe("tooLong");
  });

  it("rejects other control characters", () => {
    expect(parse("Text\u0007mit Klingel").success).toBe(false);
    expect(parse("Text\u0000").success).toBe(false);
  });

  it("applies the same way to the Excel import", () => {
    const row = { ...actionBody, date: "01.06.2099", district: 1 };
    expect(excelRowSchema.safeParse(row).success).toBe(true);
    expect(excelRowSchema.safeParse({ ...row, description: "Zeile 1\r\nZeile 2" }).data?.description).toBe(
      "Zeile 1\nZeile 2"
    );
    expect(excelRowSchema.safeParse({ ...row, description: "a".repeat(DESCRIPTION_MAX + 1) }).success).toBe(false);
  });
});

describe("POST /api/actions: description", () => {
  beforeEach(() => {
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.action.create.mockResolvedValue({ id: "new" });
  });

  async function post(body: Record<string, unknown>) {
    await mockAuth(EXPERT_TEAM_A);
    const { POST } = await import("@/app/api/actions/route");
    return POST(createJsonRequest("/api/actions", body));
  }

  it("stores the description", async () => {
    const res = await post({ ...actionBody, description: "Wir laufen los und klingeln." });
    expect(res.status).toBe(201);
    expect(mockPrisma.action.create.mock.calls[0][0].data.description).toBe("Wir laufen los und klingeln.");
  });

  it("stores null without a description", async () => {
    await post(actionBody);
    expect(mockPrisma.action.create.mock.calls[0][0].data.description).toBeNull();
  });

  it("rejects a too long description with a German message", async () => {
    const res = await post({ ...actionBody, description: "a".repeat(DESCRIPTION_MAX + 1) });
    expect(res.status).toBe(400);
    const body = await jsonOf(res);
    expect(body).toMatchObject({ code: "validation", issues: [{ field: "description", rule: "tooLong", limit: DESCRIPTION_MAX }] });
    expect(errorTexts(translator("de"), BERLIN_MITTE).apiErrorText(body, "")).toBe(`Beschreibung darf höchstens ${DESCRIPTION_MAX} Zeichen lang sein`);
    expect(mockPrisma.action.create).not.toHaveBeenCalled();
  });
});

describe("PUT /api/actions/[id]: description", () => {
  const existing = {
    id: "action-1",
    ...actionRow(actionBody),
    description: "Alte Beschreibung",
    date: new Date("2099-06-01"),
    teams: [{ teamId: "team-1" }],
    status: "ACTIVE",
    createdById: "admin-1",
    signups: [{ firstName: "Erika", email: "erika@example.org", cancelToken: "tok" }],
  } satisfies MockRow<"action">;

  async function put(body: Record<string, unknown>) {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(existing);
    mockPrisma.action.update.mockResolvedValue(existing);
    const { PUT } = await import("@/app/api/actions/[id]/route");
    return PUT(createJsonRequest("/api/actions/action-1", body, "PUT"), {
      params: Promise.resolve({ id: "action-1" }),
    });
  }

  it("changes the description without a change email and without status CHANGED", async () => {
    const res = await put({ ...actionBody, description: "Neue Beschreibung" });
    expect(res.status).toBe(200);
    const { data } = mockPrisma.action.update.mock.calls[0][0];
    expect(data.description).toBe("Neue Beschreibung");
    expect(data.status).toBe("ACTIVE");
    const { sendEmail } = await import("@/lib/email");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("a change that matters to volunteers is emailed, with their first name", async () => {
    await put({ ...actionBody, address: "Leopoldplatz 1, 13353 Berlin" });
    const { sendEmail } = await import("@/lib/email");
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const mail = vi.mocked(sendEmail).mock.calls[0][0];
    expect(mail).toMatchObject({ to: "erika@example.org", type: "CHANGE" });
    expect(mail.html).toContain("Hallo Erika,");
  });

  it("clears the description when the field is empty", async () => {
    await put({ ...actionBody, description: "" });
    expect(mockPrisma.action.update.mock.calls[0][0].data.description).toBeNull();
  });

  it("leaves the description unchanged when the field is missing", async () => {
    await put(actionBody);
    expect(mockPrisma.action.update.mock.calls[0][0].data.description).toBeUndefined();
  });
});

describe('Excel: column "Beschreibung"', () => {
  async function workbookBuffer(rows: Record<string, unknown>[]): Promise<ArrayBuffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Aktionen");
    const headers = Object.keys(rows[0]);
    sheet.addRow(headers);
    for (const row of rows) sheet.addRow(headers.map((h) => row[h]));
    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as ArrayBuffer;
  }

  it("reads multi-line and partly formatted text", async () => {
    const { parseExcelFile } = await import("@/lib/excel");
    const buffer = await workbookBuffer([
      { "Titel": "Wahlforum", "Beschreibung": "Klatschen\nFragen stellen" },
      { "Titel": "Lucky Walk", "Beschreibung": { richText: [{ text: "Wir " }, { font: { bold: true }, text: "laufen" }] } },
      { "Titel": "Infostand", "Beschreibung": null },
    ]);
    const rows = await parseExcelFile(buffer);
    expect(rows.map((r) => r.description)).toEqual(["Klatschen\nFragen stellen", "Wir laufen", undefined]);
  });

  it("the template contains the column", async () => {
    const { createTemplateExcel, parseExcelFile } = await import("@/lib/excel");
    const buffer = await createTemplateExcel("de", BERLIN_MITTE, [{ name: "Mitte" }]);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const headers = workbook.worksheets[0].getRow(1).values as unknown[];
    expect(headers).toContain("Beschreibung");
    // The template stays importable: the empty example description is valid
    const [row] = await parseExcelFile(new Uint8Array(buffer).buffer);
    expect(excelRowSchema.safeParse({ ...row, district: 1 }).success).toBe(true);
  });

  it("the import stores the cleaned-up description", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.district.findMany.mockResolvedValue([{ id: "district-1", number: 1, name: "Mitte" }]);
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

describe("confirmation email: description", () => {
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

  it("shows the description escaped and with line breaks", () => {
    const { html } = signupConfirmationEmail("de", BERLIN_MITTE, "Erika", null, [
      { ...action, description: "Klatschen\n<b>kluge</b> Fragen stellen" },
    ]);
    expect(html).toContain("Klatschen<br>&lt;b&gt;kluge&lt;/b&gt; Fragen stellen");
    expect(htmlToText(html)).toContain("Klatschen\n<b>kluge</b> Fragen stellen");
  });

  it("leaves out the paragraph without a description", () => {
    const withText = signupConfirmationEmail("de", BERLIN_MITTE, "Erika", null, [{ ...action, description: "x" }]).html;
    const withoutText = signupConfirmationEmail("de", BERLIN_MITTE, "Erika", null, [{ ...action, description: null }]).html;
    expect(withText).toContain("overflow-wrap:anywhere");
    expect(withoutText).not.toContain("overflow-wrap:anywhere");
    expect(withoutText.match(/<p[ >]/g)!.length).toBe(withText.match(/<p[ >]/g)!.length - 1);
  });
});
