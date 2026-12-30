/**
 * The settings of the chapters while the app runs: neutral values for empty ones,
 * what happens when the server starts, and how often the database is read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSettings } from "@/lib/chapter-defaults";
import { settingsFormSchema, type ChapterSettingsData } from "@/lib/chapter-schema";
import { FIRST_CHAPTER, FIRST_CHAPTER_ID, FIRST_DISTRICTS } from "@/lib/first-chapter";
import { operatorOf, PLATFORM } from "@/lib/platform-config";
import { prepareSettings } from "@/lib/startup";
import { BERLIN_MITTE, BERLIN_MITTE_SETTINGS } from "../chapter-fixtures";
import { mockModel, type MockClient } from "../prisma-mock";

const mockPrisma = {
  chapter: mockModel("chapter", "findMany", "updateMany"),
  chapterDomain: mockModel("chapterDomain", "count", "createMany"),
  district: mockModel("district", "count", "create"),
  team: mockModel("team", "count", "create"),
} satisfies MockClient;
const client = { ...mockPrisma, $transaction: (run: (tx: typeof mockPrisma) => unknown) => run(mockPrisma) };
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
const request = { headers: new Headers() };
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));

const stored = (settings: ChapterSettingsData) => ({ id: FIRST_CHAPTER_ID, status: "LIVE" as const, createdAt: new Date(), updatedAt: new Date(), ...settings });

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.chapter.findMany.mockResolvedValue([]);
  mockPrisma.chapter.updateMany.mockResolvedValue({ count: 0 });
  mockPrisma.district.count.mockResolvedValue(0);
  mockPrisma.team.count.mockResolvedValue(0);
  mockPrisma.district.create.mockResolvedValue({ id: "district-1" });
});

describe("the values in the code", () => {
  it("the first chapter passes the checks of the settings form", () => {
    const { mapLatitude: _latitude, mapLongitude: _longitude, mapZoom: _zoom, ...form } = FIRST_CHAPTER;
    const month = FIRST_CHAPTER.privacyPolicyDate.toISOString().slice(0, 7);
    expect(settingsFormSchema.parse({ ...form, privacyPolicyDate: month })).toEqual(form);
    expect(new Set(FIRST_DISTRICTS.map(({ number }) => number)).size).toBe(FIRST_DISTRICTS.length);
  });

  it("it runs the platform itself, every other chapter names it as the operator", () => {
    expect(operatorOf(FIRST_CHAPTER)).toBeNull();
    expect(operatorOf(BERLIN_MITTE)).toBe(PLATFORM.operator);
  });
});

describe("settings a chapter hasn't chosen", () => {
  const resolve = (changes: Partial<ChapterSettingsData>) => resolveSettings({ id: FIRST_CHAPTER_ID, hostname: BERLIN_MITTE.hostname, ...BERLIN_MITTE_SETTINGS, ...changes });

  it("get neutral values, never those of another chapter", () => {
    expect(resolve({})).toMatchObject({ defaultLocale: "de", theme: "brutalist", districtType: "ELECTORAL_DISTRICT", showDistrictNumbers: true });
  });

  it("the choice of the chapter wins", () => {
    expect(resolve({ defaultLanguage: "EN", theme: "EMERALD", districtType: "CITY_DISTRICT", showDistrictNumbers: false })).toMatchObject({
      defaultLocale: "en", theme: "emerald", districtType: "CITY_DISTRICT", showDistrictNumbers: false,
    });
  });
});

describe("start of the server", () => {
  const start = () => prepareSettings(client as never, {});
  beforeEach(() => {
    mockPrisma.chapterDomain.count.mockResolvedValue(1);
  });

  it("the first start fills in the first chapter and takes it live", async () => {
    mockPrisma.chapter.updateMany.mockResolvedValue({ count: 1 });
    const { problems, notes } = await start();
    expect(problems).toEqual([]);
    expect(notes).toEqual([expect.stringContaining("filled in")]);
    const [{ where, data }] = mockPrisma.chapter.updateMany.mock.calls[0];
    expect(data).toEqual({ ...FIRST_CHAPTER, status: "LIVE" });
    // Never overwrites what somebody has changed, or another container has just stored
    expect(where).toEqual({ id: FIRST_CHAPTER_ID, status: "DRAFT", shortName: null });
  });

  it("it creates the districts, with one team each", async () => {
    mockPrisma.chapter.updateMany.mockResolvedValue({ count: 1 });
    await start();
    expect(mockPrisma.district.create.mock.calls.map(([{ data }]) => data.name)).toEqual(FIRST_DISTRICTS.map(({ name }) => name));
    expect(mockPrisma.team.create).toHaveBeenCalledTimes(FIRST_DISTRICTS.length);
    expect(mockPrisma.team.create.mock.calls[0][0].data).toEqual({ chapterId: FIRST_CHAPTER_ID, districtId: "district-1", name: `Team ${FIRST_DISTRICTS[0].name}` });
  });

  it.each(["district", "team"] as const)("but none in a database that has a %s from before", async (model) => {
    mockPrisma.chapter.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma[model].count.mockResolvedValue(1);
    await start();
    expect(mockPrisma.district.create).not.toHaveBeenCalled();
    expect(mockPrisma.team.create).not.toHaveBeenCalled();
  });

  it("says and creates nothing on later starts", async () => {
    mockPrisma.chapter.findMany.mockResolvedValue([stored(BERLIN_MITTE_SETTINGS)]);
    expect(await start()).toEqual({ problems: [], notes: [] });
    expect(mockPrisma.district.create).not.toHaveBeenCalled();
  });

  it("names an open chapter that lacks something, and what", async () => {
    const incomplete = { ...stored(BERLIN_MITTE_SETTINGS), teamNames: null, dpoEmail: null, dpoContactUrl: null };
    mockPrisma.chapter.findMany.mockResolvedValue([stored(FIRST_CHAPTER), incomplete]);
    expect((await start()).problems).toEqual([`The settings of ${BERLIN_MITTE.fullName} lack: teamNames, dpoEmail`]);
    expect(mockPrisma.chapter.findMany.mock.calls[0][0]).toMatchObject({ where: { status: { not: "DRAFT" } } });
  });
});

describe("address of the first chapter", () => {
  const start = (url?: string) => prepareSettings(client as never, { NEXTAUTH_URL: url });

  beforeEach(() => {
    mockPrisma.chapterDomain.count.mockResolvedValue(0);
  });

  it.each([
    ["https://Actions.Example.org/", "actions.example.org"],
    ["https://actions.example.org:8443", "actions.example.org:8443"],
    ["http://localhost:3200", "localhost:3200"],
  ])("%s is registered as %s", async (url, hostname) => {
    expect((await start(url)).problems).toEqual([]);
    expect(mockPrisma.chapterDomain.createMany.mock.calls).toEqual([
      [{ data: { hostname, chapterId: FIRST_CHAPTER_ID, isPrimary: true }, skipDuplicates: true }],
    ]);
  });

  it.each([undefined, "", "not-a-url", "http://actions.example.org", "ftp://actions.example.org"])("refuses %s", async (url) => {
    const { problems } = await start(url);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("NEXTAUTH_URL");
    expect(mockPrisma.chapterDomain.createMany).not.toHaveBeenCalled();
  });

  it("the variable counts only once", async () => {
    mockPrisma.chapterDomain.count.mockResolvedValue(1);
    expect(await start()).toEqual({ problems: [], notes: [] });
    const { problems, notes } = await start("https://other.example.org");
    expect(problems).toEqual([]);
    expect(notes.join()).toContain("NEXTAUTH_URL");
    expect(mockPrisma.chapterDomain.createMany).not.toHaveBeenCalled();
  });
});

describe("settings by address", () => {
  const load = () => vi.importActual<typeof import("@/lib/chapter-settings")>("@/lib/chapter-settings");
  const OTHER_ID = "0197a000-0000-7000-8000-0000000000bb";
  const domain = (chapterId: string, hostname: string, isPrimary: true | null) => ({ chapterId, hostname, isPrimary, createdAt: new Date() });
  const berlin = {
    ...stored(BERLIN_MITTE_SETTINGS),
    domains: [domain(FIRST_CHAPTER_ID, "former.example.org", null), domain(FIRST_CHAPTER_ID, BERLIN_MITTE.hostname, true)],
  };
  const leipzig = { ...stored(FIRST_CHAPTER), id: OTHER_ID, domains: [domain(OTHER_ID, "leipzig.example.org", true)] };
  const requestTo = (host: string, more: Record<string, string> = {}) => {
    request.headers = new Headers({ host, ...more });
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    (await load()).forgetChapterSettings();
    mockPrisma.chapter.findMany.mockReset().mockResolvedValue([berlin, leipzig]);
    requestTo(BERLIN_MITTE.hostname);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("the header Host decides, and nothing else a visitor can send", async () => {
    const { getChapterSettings } = await load();
    expect(await getChapterSettings()).toEqual(BERLIN_MITTE);
    requestTo("Leipzig.Example.org:443", { "x-forwarded-host": BERLIN_MITTE.hostname, forwarded: `host=${BERLIN_MITTE.hostname}` });
    expect(await getChapterSettings()).toMatchObject({ id: OTHER_ID, origin: "https://leipzig.example.org" });
  });

  it("every domain leads to the chapter, links always have the primary one", async () => {
    const { chapterOfHost } = await load();
    expect(await chapterOfHost("former.example.org")).toEqual(BERLIN_MITTE);
  });

  it.each(["evil.example", "example.org", "x.leipzig.example.org", "leipzig.example.org.evil.example", "leipzig.example.org:8080", "", "%", null])(
    "the host %s belongs to no chapter",
    async (host) => {
      const { chapterOfHost, getChapterSettings } = await load();
      expect(await chapterOfHost(host)).toBeNull();
      requestTo(host ?? "");
      await expect(getChapterSettings()).rejects.toThrow("No chapter has this host");
    }
  );

  it("a draft is not even read", async () => {
    const { getChapterSettings, liveChapters } = await load();
    expect((await liveChapters()).map(({ id }) => id)).toEqual([FIRST_CHAPTER_ID, OTHER_ID]);
    expect(mockPrisma.chapter.findMany.mock.calls[0][0]).toMatchObject({ where: { status: { in: ["LIVE", "ARCHIVED"] } } });
    await expect(getChapterSettings("0197a000-0000-7000-8000-0000000000cc")).rejects.toThrow("not open");
  });

  it("an archived chapter still has its address, but is not live", async () => {
    mockPrisma.chapter.findMany.mockResolvedValue([berlin, { ...leipzig, status: "ARCHIVED" }]);
    const { chapterOfHost, liveChapters, openedChapters } = await load();
    expect((await liveChapters()).map(({ id }) => id)).toEqual([FIRST_CHAPTER_ID]);
    expect(await openedChapters()).toHaveLength(2);
    expect((await chapterOfHost(leipzig.domains[0].hostname))?.archived).toBe(true);
    expect((await chapterOfHost(BERLIN_MITTE.hostname))?.archived).toBeUndefined();
  });

  it("a chapter with a missing setting doesn't take down the others", async () => {
    mockPrisma.chapter.findMany.mockResolvedValue([{ ...berlin, contactEmail: null }, { ...leipzig, domains: [] }, { ...leipzig, id: "c3", domains: [domain("c3", "c.example.org", true)] }]);
    const { liveChapters, chapterOfHost } = await load();
    expect((await liveChapters()).map(({ id }) => id)).toEqual(["c3"]);
    expect(await chapterOfHost(BERLIN_MITTE.hostname)).toBeNull();
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it("reads the database at most once a minute, and again after a change", async () => {
    const { getChapterSettings, forgetChapterSettings } = await load();
    await getChapterSettings();
    await getChapterSettings(OTHER_ID);
    expect(mockPrisma.chapter.findMany).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_001);
    await getChapterSettings();
    expect(mockPrisma.chapter.findMany).toHaveBeenCalledTimes(2);
    forgetChapterSettings();
    await getChapterSettings();
    expect(mockPrisma.chapter.findMany).toHaveBeenCalledTimes(3);
  });

  it("keeps the last settings during an outage of the database", async () => {
    const { getChapterSettings } = await load();
    await getChapterSettings();
    vi.advanceTimersByTime(60_001);
    mockPrisma.chapter.findMany.mockRejectedValueOnce(new Error("down"));
    expect((await getChapterSettings()).fullName).toBe(BERLIN_MITTE.fullName);
  });
});
