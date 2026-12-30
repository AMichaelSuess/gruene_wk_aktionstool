/**
 * /api/platform/chapters/[id]/settings: the settings of a chapter that is live. Who may
 * call it is tested in route-access.test.ts and platform-admin.test.ts; drafts and
 * districts, with a real database, in isolation/handlers.db.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetChapterSettings } from "@/lib/chapter-settings";
import { FIRST_CHAPTER_ID, readChapterVariables, SETTING_VARIABLES } from "@/lib/chapter-import";
import { BERLIN_MITTE_ENV } from "../chapter-fixtures";
import { ADMIN_SESSION, createJsonRequest, createRequest, mockAuth } from "./helpers";
import { person } from "../people";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const mockPrisma = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
const db = {
  user: mockModel("user", "findUnique"),
  chapter: mockModel("chapter", "findUniqueOrThrow", "update"),
  district: mockModel("district", "findMany"),
  chapterDomain: mockModel("chapterDomain", "findMany"),
  $transaction: vi.fn((work: (tx: unknown) => unknown) => work(mockPrisma)),
} satisfies MockClient;
Object.assign(mockPrisma, db);

const read = readChapterVariables(BERLIN_MITTE_ENV);
if (!read.ok) throw new Error(read.problems.join());
const STORED = { id: FIRST_CHAPTER_ID, status: "LIVE" as const, createdAt: new Date(), updatedAt: new Date(), ...read.settings };

const DISTRICTS = [{ id: "d1", number: 1, name: "Mitte", _count: { teams: 1, actions: 0, statistics: 0 } }] satisfies MockRow<"district">[];
const DOMAINS = [{ hostname: "a.example.org" }, { hostname: "b.example.org" }] satisfies MockRow<"chapterDomain">[];
/** The form has no fields for the map */
const { mapLatitude: _latitude, mapLongitude: _longitude, mapZoom: _zoom, ...FORM } = read.settings;
const params = { params: Promise.resolve({ id: FIRST_CHAPTER_ID }) };

const NO_OFFICER = {
  dpoName: null, dpoStreet: null, dpoPostalCode: null, dpoCity: null, dpoEmail: null, dpoPhone: null, dpoContactUrl: null,
};

const search = vi.fn<(url: string) => Promise<Response>>();

beforeEach(async () => {
  vi.clearAllMocks();
  await mockAuth(ADMIN_SESSION);
  db.user.findUnique.mockResolvedValue(person({ role: "ADMIN", platformAdmin: true }));
  db.chapter.findUniqueOrThrow.mockResolvedValue({ ...STORED, domains: DOMAINS });
  db.chapterDomain.findMany.mockResolvedValue(DOMAINS);
  db.chapter.update.mockResolvedValue(STORED);
  db.district.findMany.mockResolvedValue(DISTRICTS);
  vi.stubGlobal("fetch", search);
  search.mockRejectedValue(new Error("Nothing to look up"));
  // The platform defaults of the machine must not decide what is missing
  for (const name of Object.values(SETTING_VARIABLES)) vi.stubEnv(name, "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function get() {
  const { GET } = await import("@/app/api/platform/chapters/[id]/settings/route");
  const data = await jsonOf(await GET(createRequest("/api/platform/chapters/x/settings"), params));
  if (!("settings" in data)) throw new Error("no settings");
  return data;
}

async function put(changes: Record<string, unknown>) {
  const { PUT } = await import("@/app/api/platform/chapters/[id]/settings/route");
  const { settings, districts, addresses } = await get();
  const [mainAddress, ...otherAddresses] = addresses.map(({ hostname }) => hostname);
  return PUT(createJsonRequest("/api/platform/chapters/x/settings", { ...settings, districts, mainAddress, otherAddresses, ...changes }, "PUT"), params);
}

describe("GET", () => {
  it("returns the settings the way PUT takes them", async () => {
    const { settings } = await get();
    expect(settings).toMatchObject({ fullName: STORED.fullName, privacyPolicyDate: "2026-03", theme: null });
    expect((await put({})).status).toBe(200);
    expect(db.chapter.update.mock.calls[0][0].data).toEqual(FORM);
    // The same city, so the map stays as it is
    expect(search).not.toHaveBeenCalled();
  });

  it("says what applies while a setting is empty", async () => {
    vi.stubEnv("ORG_TEAM_NAMES", "Euer Team");
    const { defaults } = await get();
    expect(defaults).toMatchObject({ teamNames: "Euer Team", dpoName: null, showDistrictNumbers: true });
  });
});

describe("PUT", () => {
  it("applies at once and logs the names of the changed settings, never the values", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    expect((await put({ contactEmail: "new@example.org", embedDomains: ["https://www.example.org"] })).status).toBe(200);
    expect(forgetChapterSettings).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls.at(-1)?.[0]);
    expect(JSON.parse(line)).toMatchObject({ event: "SETTINGS_CHANGED", fields: ["contactEmail", "embedDomains"] });
    expect(line).not.toContain("new@example.org");
    log.mockRestore();
  });

  it.each([
    [{ fullName: " " }, "fullName", "required"],
    [{ imprintUrl: "javascript:alert(1)" }, "imprintUrl", "invalidUrl"],
    [{ dpoContactUrl: "javascript:alert(1)" }, "dpoContactUrl", "invalidUrl"],
    [{ embedDomains: ["https://a.org; script-src *"] }, "embedDomains.0", "invalidEmbedDomain"],
    [{ embedDomains: ["*"] }, "embedDomains.0", "invalidEmbedDomain"],
    [{ privacyPolicyDate: "2026-13" }, "privacyPolicyDate", "monthFormat"],
    [{ senderName: "A\r\nBcc: x@example.org" }, "senderName", "lineBreaks"],
    [{ geocodingCity: null }, "geocodingCity", "required"],
    [{ districts: [] }, "districts", "required"],
    [{ dpoCity: null }, "dpoCity", "required"],
    [{ mainAddress: null, otherAddresses: [] }, "mainAddress", "required"],
    [{ mainAddress: null }, "mainAddress", "required"],
    [{ mainAddress: "https://a.example.org" }, "mainAddress", "invalidHostname"],
    [{ otherAddresses: ["A.example.org"] }, "otherAddresses", "duplicateEntry"],
  ])("refuses %o", async (changes, field, rule) => {
    const res = await put(changes);
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "validation", issues: [{ field, rule }] });
    expect(db.chapter.update).not.toHaveBeenCalled();
    expect(forgetChapterSettings).not.toHaveBeenCalled();
  });

  it("looks up a new city, shows it on the map and says which place was found", async () => {
    search.mockResolvedValue(Response.json([{ lat: "51.34", lon: "12.37", display_name: "Leipzig, Sachsen", boundingbox: ["51.23", "51.44", "12.23", "12.55"] }]));
    const res = await put({ geocodingCity: "Leipzig" });
    expect(await jsonOf(res)).toMatchObject({ place: "Leipzig, Sachsen" });
    expect(db.chapter.update.mock.calls[0][0].data).toMatchObject({ geocodingCity: "Leipzig", mapLatitude: 51.34, mapLongitude: 12.37, mapZoom: 11 });
  });

  it("a city that isn't found, or a search that doesn't answer → an answer that says so, and nothing is saved", async () => {
    search.mockResolvedValue(Response.json([]));
    expect(await jsonOf(await put({ geocodingCity: "Xqzvw" }))).toMatchObject({ issues: [{ field: "geocodingCity", rule: "placeNotFound" }] });
    search.mockRejectedValue(new Error("down"));
    const res = await put({ geocodingCity: "Leipzig" });
    expect(res.status).toBe(503);
    expect(await jsonOf(res)).toMatchObject({ code: "mapSearchFailed" });
    expect(db.chapter.update).not.toHaveBeenCalled();
  });

  it("refuses to empty a setting without a default, or the server could not start again", async () => {
    const res = await put({ ...NO_OFFICER, teamNames: null });
    expect(await jsonOf(res)).toMatchObject({ issues: [{ field: "dpoName", rule: "required" }, { field: "teamNames", rule: "required" }] });
    vi.stubEnv("ORG_TEAM_NAMES", "Euer Team");
    expect((await put({ teamNames: null })).status).toBe(200);
  });
});
