/**
 * Security tests: limits for the Excel import
 *
 * A very large file, a zip bomb or tens of thousands of rows must not bring
 * the server down. Geocoding sticks to Nominatim's 1 request/second.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BERLIN_MITTE } from "../chapter-fixtures";
import ExcelJS from "exceljs";
import { mockAuth, EXPERT_TEAM_A } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const mockPrisma = {
  district: mockModel("district", "findMany"),
  team: mockModel("team", "findMany", "count"),
  action: mockModel("action", "findFirst", "create"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));

const parseSpy = vi.fn<(buffer: ArrayBuffer) => ReturnType<typeof import("@/lib/excel").parseExcelFile> | undefined>();
vi.mock("@/lib/excel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/excel")>();
  return {
    ...actual,
    parseExcelFile: (buf: ArrayBuffer) => parseSpy(buf) ?? actual.parseExcelFile(buf),
  };
});

async function xlsxBuffer(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Aktionen").addRow(["Titel", "Datum"]);
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer).slice().buffer;
}

function upload(content: BlobPart, name = "actions.xlsx") {
  const form = new FormData();
  form.append("file", new File([content], name));
  return new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form });
}

beforeEach(async () => {
  vi.clearAllMocks();
  mockPrisma.district.findMany.mockResolvedValue([]);
  mockPrisma.team.findMany.mockResolvedValue([]);
  mockPrisma.team.count.mockResolvedValue(1);
  parseSpy.mockReturnValue(undefined);
  await mockAuth(EXPERT_TEAM_A);
});

describe("POST /api/actions/import: limits", () => {
  it("file over 5 MB → 413, not read", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(upload(new Uint8Array(5 * 1024 * 1024 + 1)));
    expect(res.status).toBe(413);
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it("Content-Length well over 5 MB → 413 before reading", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const req = new NextRequest("http://localhost:3000/api/actions/import", {
      method: "POST",
      headers: { "content-length": String(50 * 1024 * 1024) },
      body: "x",
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
  });

  it("not an .xlsx file → 400", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(upload(await xlsxBuffer(), "actions.xls"));
    expect(res.status).toBe(400);
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it("file is not a zip → 400", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const res = await POST(upload(new TextEncoder().encode("kein excel"), "a.xlsx"));
    expect(res.status).toBe(400);
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it("zip bomb (over 100 MB unpacked) → 413, not unpacked", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const buf = await xlsxBuffer();

    // Set the uncompressed size of the first entry in the central directory to 200 MB
    const view = new DataView(buf);
    let eocd = buf.byteLength - 22;
    while (view.getUint32(eocd, true) !== 0x06054b50) eocd--;
    const cd = view.getUint32(eocd + 16, true);
    view.setUint32(cd + 24, 200 * 1024 * 1024, true);

    const res = await POST(upload(buf));
    expect(res.status).toBe(413);
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it("more than 2000 rows → 400", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const row = {
      title: "Infostand",
      date: "2099-06-01",
      startTime: "10:00",
      endTime: "12:00",
      address: "Alexanderplatz 1",
      district: 1,
      category: "INFO_STAND",
      contactName: "Lara Test",
      contactEmail: "lara@test.de",
      contactPhone: "030123456",
    };
    parseSpy.mockReturnValue(Promise.resolve(Array.from({ length: 2001 }, () => row)));
    const res = await POST(upload(await xlsxBuffer()));
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "tooManyRows", limit: 2000 });
  });

  it("valid small file is read", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    parseSpy.mockReturnValue(Promise.resolve([]));
    const res = await POST(upload(await xlsxBuffer()));
    expect(res.status).toBe(200);
    expect(parseSpy).toHaveBeenCalledOnce();
  });

  it("import looks up at most 100 different addresses (geocoding queue stays free)", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const { geocodeAddress } = await import("@/lib/geocoding");
    mockPrisma.district.findMany.mockResolvedValue([{ id: "district-1", number: 1, name: "Mitte" }]);
    mockPrisma.action.findFirst.mockResolvedValue(null);
    mockPrisma.action.create.mockResolvedValue({});
    vi.mocked(geocodeAddress).mockResolvedValue({ latitude: 52.5, longitude: 13.4, displayName: "" });

    parseSpy.mockReturnValue(
      Promise.resolve(
        Array.from({ length: 150 }, (_, i) => ({
          title: `Aktion ${i}`,
          date: "01.06.2099",
          startTime: "10:00",
          endTime: "12:00",
          address: `Teststraße ${i}`,
          district: 1,
          category: "INFO_STAND",
          contactName: "Lara",
          contactEmail: "lara@example.org",
          contactPhone: "030123456",
        }))
      )
    );

    const req = upload(await xlsxBuffer());
    const form = await req.formData();
    form.append("import", "true");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));
    const body = await jsonOf(res);

    expect(res.status).toBe(200);
    expect(body.created).toBe(150);
    expect(geocodeAddress).toHaveBeenCalledTimes(100);
    expect(body.withoutCoordinates).toBe(50);
    expect(body.geocodeLimit).toBe(100);
    expect(body.notFound).toEqual([]);
  });

  it("import names every action whose address was not found, also when two share it", async () => {
    const { POST } = await import("@/app/api/actions/import/route");
    const { geocodeAddress } = await import("@/lib/geocoding");
    mockPrisma.district.findMany.mockResolvedValue([{ id: "district-1", number: 1, name: "Mitte" }]);
    mockPrisma.action.findFirst.mockResolvedValue(null);
    for (const id of ["a", "b", "c"]) mockPrisma.action.create.mockResolvedValueOnce({ id });
    vi.mocked(geocodeAddress).mockImplementation(async (_chapter, address) =>
      address === "Known 1" ? { latitude: 52.5, longitude: 13.4, displayName: "" } : null
    );
    parseSpy.mockResolvedValue(
      ["Known 1", "Typo 2", "Typo 2"].map((address, i) => ({
        title: `Aktion ${i}`,
        date: "01.06.2099",
        startTime: "10:00",
        endTime: "12:00",
        address,
        district: 1,
        category: "INFO_STAND",
        contactName: "Lara",
        contactEmail: "lara@example.org",
        contactPhone: "030123456",
      }))
    );

    const form = await upload(await xlsxBuffer()).formData();
    form.append("import", "true");
    const res = await POST(new NextRequest("http://localhost:3000/api/actions/import", { method: "POST", body: form }));

    expect(await jsonOf(res)).toMatchObject({
      created: 3,
      withoutCoordinates: 0,
      notFound: [
        { id: "b", title: "Aktion 1", address: "Typo 2" },
        { id: "c", title: "Aktion 2", address: "Typo 2" },
      ],
    });
  });
});

describe("xlsxUncompressedSize", () => {
  it("returns a plausible size for a real .xlsx", async () => {
    const { xlsxUncompressedSize } = await vi.importActual<typeof import("@/lib/excel")>("@/lib/excel");
    const size = xlsxUncompressedSize(await xlsxBuffer());
    expect(size).toBeGreaterThan(0);
    expect(size).toBeLessThan(1024 * 1024);
  });
});

describe("Geocoding: at most 1 request per second", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("three simultaneous calls reach Nominatim at intervals of ≥ 1.1 s", async () => {
    vi.useFakeTimers();
    const times: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        times.push(Date.now());
        return new Response("[]", { status: 200 });
      })
    );
    const { geocodeAddress } = await vi.importActual<typeof import("@/lib/geocoding")>("@/lib/geocoding");

    const all = Promise.all([geocodeAddress(BERLIN_MITTE, "a"), geocodeAddress(BERLIN_MITTE, "b"), geocodeAddress(BERLIN_MITTE, "c")]);
    await vi.advanceTimersByTimeAsync(5_000);
    await all;

    expect(times).toHaveLength(3);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(1100);
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(1100);
  });
});

describe("Geocoding: timeout and User-Agent", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("request has a timeout and a User-Agent with a contact URL", async () => {
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { geocodeAddress } = await vi.importActual<typeof import("@/lib/geocoding")>("@/lib/geocoding");

    await geocodeAddress(BERLIN_MITTE, "Alexanderplatz 1");

    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect((init.headers as Record<string, string>)["User-Agent"]).toMatch(
      /^[A-Za-z0-9]+-CampaignActions\/1\.0 \(\+https:\/\/\S+\)$/
    );
  });

  it("timeout → null instead of a hanging request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("timeout", "TimeoutError");
      })
    );
    const { geocodeAddress } = await vi.importActual<typeof import("@/lib/geocoding")>("@/lib/geocoding");
    expect(await geocodeAddress(BERLIN_MITTE, "Irgendwo")).toBeNull();
  });
});
