/**
 * The settings of the chapter while the app runs: defaults for empty ones,
 * what happens when the server starts, and how often the database is read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSettings, settingsProblems } from "@/lib/chapter-defaults";
import { FIRST_CHAPTER_ID, readChapterVariables, readPlatformDefaults, SETTING_VARIABLES, type Env } from "@/lib/chapter-import";
import type { ChapterSettingsData } from "@/lib/chapter-schema";
import { initialDistricts } from "@/lib/initial-districts";
import { prepareSettings } from "@/lib/startup";
import { BERLIN_MITTE, BERLIN_MITTE_ENV, LEIPZIG_ENV } from "../chapter-fixtures";
import { mockModel, type MockClient } from "../prisma-mock";

const mockPrisma = {
  chapter: mockModel("chapter", "findMany", "findUniqueOrThrow", "count", "updateMany"),
  chapterDomain: mockModel("chapterDomain", "count", "createMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
const request = { headers: new Headers() };
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(request.headers) }));

function stored(env: Env, changes: Partial<ChapterSettingsData> = {}) {
  const read = readChapterVariables(env);
  if (!read.ok) throw new Error(read.problems.join("\n"));
  return { id: FIRST_CHAPTER_ID, status: "LIVE" as const, createdAt: new Date(), updatedAt: new Date(), ...read.settings, ...changes };
}

const NO_OFFICER = {
  dpoName: null, dpoStreet: null, dpoPostalCode: null, dpoCity: null, dpoEmail: null, dpoPhone: null, dpoContactUrl: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.chapter.findMany.mockResolvedValue([]);
});

describe("defaults for empty settings", () => {
  const resolve = (changes: Partial<ChapterSettingsData>, env: Env) =>
    resolveSettings({ ...stored(BERLIN_MITTE_ENV, changes), hostname: BERLIN_MITTE.hostname }, readPlatformDefaults(env).defaults);

  it("the value of the chapter wins over the platform default", () => {
    expect(resolve({}, LEIPZIG_ENV)).toMatchObject({ ok: true, chapter: { teamNames: BERLIN_MITTE.teamNames, dpo: BERLIN_MITTE.dpo } });
  });

  it("the default language is German until the chapter chooses another one", () => {
    expect(resolve({}, {})).toMatchObject({ chapter: { defaultLocale: "de" } });
    expect(resolve({ defaultLanguage: "EN" }, {})).toMatchObject({ chapter: { defaultLocale: "en" } });
  });

  it("a campaign text in only one language is shown in both", () => {
    const platform = { ...LEIPZIG_ENV, NEXT_PUBLIC_HERO_TITLE: "Plattform" };
    const titles = (changes: Partial<ChapterSettingsData>, env: Env) => {
      const resolved = resolve(changes, env);
      return resolved.ok && [resolved.chapter.hero.de.title, resolved.chapter.hero.en.title];
    };
    expect(titles({ heroTitleDe: "Hallo", heroTitleEn: "Hello" }, platform)).toEqual(["Hallo", "Hello"]);
    expect(titles({ heroTitleDe: "Hallo" }, platform)).toEqual(["Hallo", "Hallo"]);
    expect(titles({ heroTitleEn: "Hello" }, platform)).toEqual(["Hello", "Hello"]);
    expect(titles({}, platform)).toEqual(["Plattform", "Plattform"]);
    expect(titles({}, LEIPZIG_ENV)).toEqual(["Mach mit im Wahlkampf!", "Join our campaign!"]);
  });

  it("an empty value takes the platform default", () => {
    expect(resolve({ teamNames: null, theme: null, districtType: null }, LEIPZIG_ENV)).toMatchObject({
      ok: true,
      chapter: { teamNames: "Euer Wahlkampfteam", theme: "emerald", districtType: "CITY_DISTRICT" },
    });
  });

  it("the details of two data protection officers never mix", () => {
    const resolved = resolve(NO_OFFICER, LEIPZIG_ENV);
    expect(resolved).toMatchObject({ ok: true, chapter: { dpo: { name: "Vetter Consulting", email: null, phone: null } } });
    // The other way round: the chapter's own officer has no contact form
    expect(resolve({}, LEIPZIG_ENV)).toMatchObject({ ok: true, chapter: { dpo: { contactUrl: null } } });
  });

  it("without any value, names what is missing instead of showing Berlin-Mitte", () => {
    const empty = { ...NO_OFFICER, teamNames: null, privacyPolicyDate: null };
    expect(resolve(empty, {})).toEqual({ ok: false, missing: ["dpoName", "teamNames", "privacyPolicyDate"] });
    const problems = settingsProblems(stored(BERLIN_MITTE_ENV, empty), {});
    expect(problems).toHaveLength(3);
    expect(problems.join()).toMatch(/DPO_NAME.*ORG_TEAM_NAMES.*PRIVACY_POLICY_DATE/);
  });

  it("an unreadable default is a problem even if the chapter has its own value", () => {
    expect(settingsProblems(stored(BERLIN_MITTE_ENV), { NEXT_PUBLIC_THEME: "blue" })[0]).toContain("NEXT_PUBLIC_THEME");
  });
});

describe("start of the server", () => {
  beforeEach(() => {
    mockPrisma.chapterDomain.count.mockResolvedValue(1);
  });

  it("imports the settings on the first start", async () => {
    mockPrisma.chapter.count.mockResolvedValue(1);
    mockPrisma.chapter.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
    const { problems, notes } = await prepareSettings(mockPrisma as never, LEIPZIG_ENV);
    expect(problems).toEqual([]);
    expect(notes.join()).toContain("imported");
  });

  it("names variables that no longer have an effect, without their values", async () => {
    mockPrisma.chapter.count.mockResolvedValue(0);
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
    const { problems, notes } = await prepareSettings(mockPrisma as never, { ...LEIPZIG_ENV, CONTACT_EMAIL: "new@example.org" });
    expect(problems).toEqual([]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/: CONTACT_EMAIL$/);
    expect(mockPrisma.chapter.updateMany).not.toHaveBeenCalled();
  });

  it("says nothing when the variables still match", async () => {
    mockPrisma.chapter.count.mockResolvedValue(0);
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
    expect(await prepareSettings(mockPrisma as never, LEIPZIG_ENV)).toEqual({ problems: [], notes: [] });
  });

  it("names a chapter whose mail server is not set up, but starts: the others can send", async () => {
    mockPrisma.chapter.count.mockResolvedValue(0);
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
    mockPrisma.chapter.findMany.mockResolvedValue([{ id: "c2", smtpProfile: "LEIPZIG" }]);
    const { problems, notes } = await prepareSettings(mockPrisma as never, LEIPZIG_ENV);
    expect(problems).toEqual([]);
    expect(notes).toEqual([expect.stringContaining("Chapter c2 can't send emails")]);
    expect((await prepareSettings(mockPrisma as never, { ...LEIPZIG_ENV, SMTP_PROFILE_LEIPZIG_HOST: "smtp.example.org" })).notes).toEqual([]);
  });

  it("names variables that serve as defaults", async () => {
    const settings = stored(LEIPZIG_ENV, { teamNames: null });
    mockPrisma.chapter.count.mockResolvedValue(0);
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(settings);
    const { notes } = await prepareSettings(mockPrisma as never, LEIPZIG_ENV);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/: ORG_TEAM_NAMES$/);
  });
});

describe("address of the first chapter", () => {
  const start = (url?: string) => prepareSettings(mockPrisma as never, { ...LEIPZIG_ENV, NEXTAUTH_URL: url });

  beforeEach(() => {
    mockPrisma.chapter.count.mockResolvedValue(0);
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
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
    ...stored(BERLIN_MITTE_ENV),
    domains: [domain(FIRST_CHAPTER_ID, "former.example.org", null), domain(FIRST_CHAPTER_ID, BERLIN_MITTE.hostname, true)],
  };
  const leipzig = { ...stored(LEIPZIG_ENV), id: OTHER_ID, domains: [domain(OTHER_ID, "leipzig.example.org", true)] };
  const requestTo = (host: string, more: Record<string, string> = {}) => {
    request.headers = new Headers({ host, ...more });
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    (await load()).forgetChapterSettings();
    mockPrisma.chapter.findMany.mockReset().mockResolvedValue([berlin, leipzig]);
    requestTo(BERLIN_MITTE.hostname);
    // The platform defaults of the machine must not count: Coolify can pass the
    // variables of the server to the Docker build, which runs the tests
    for (const name of Object.values(SETTING_VARIABLES)) vi.stubEnv(name, "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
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

  it("only chapters that are live, others are not even read", async () => {
    const { getChapterSettings, liveChapters } = await load();
    expect((await liveChapters()).map(({ id }) => id)).toEqual([FIRST_CHAPTER_ID, OTHER_ID]);
    expect(mockPrisma.chapter.findMany.mock.calls[0][0]).toMatchObject({ where: { status: "LIVE" } });
    await expect(getChapterSettings("0197a000-0000-7000-8000-0000000000cc")).rejects.toThrow("not live");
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

describe("DISTRICTS_JSON", () => {
  it("reads the current and the former names", () => {
    expect(initialDistricts({ DISTRICTS_JSON: '[{"number": 1, "name": "Mitte"}]' })).toEqual([{ number: 1, name: "Mitte" }]);
    expect(initialDistricts({ "WAHLKREISE_JSON": '[{"nummer": 1, "name": "Mitte"}]' })).toEqual([{ number: 1, name: "Mitte" }]);
    expect(initialDistricts({})).toBeNull();
  });

  it.each(["not json", "{}", "[]", '[{"name": "Mitte"}]', '[{"number": 1}]', '[{"number": 1, "name": "A"}, {"number": 1, "name": "B"}]'])(
    "refuses %s",
    (json) => {
      expect(() => initialDistricts({ DISTRICTS_JSON: json })).toThrow("DISTRICTS_JSON");
    }
  );
});
