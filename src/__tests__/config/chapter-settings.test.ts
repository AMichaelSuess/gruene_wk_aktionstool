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
  chapter: mockModel("chapter", "findUnique", "findUniqueOrThrow", "createMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

function stored(env: Env, changes: Partial<ChapterSettingsData> = {}) {
  const read = readChapterVariables(env);
  if (!read.ok) throw new Error(read.problems.join("\n"));
  return { id: FIRST_CHAPTER_ID, createdAt: new Date(), updatedAt: new Date(), ...read.settings, ...changes };
}

const NO_OFFICER = {
  dpoName: null, dpoStreet: null, dpoPostalCode: null, dpoCity: null, dpoEmail: null, dpoPhone: null, dpoContactUrl: null,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("defaults for empty settings", () => {
  const resolve = (changes: Partial<ChapterSettingsData>, env: Env) =>
    resolveSettings(stored(BERLIN_MITTE_ENV, changes), readPlatformDefaults(env).defaults);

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
  it("imports the settings on the first start", async () => {
    mockPrisma.chapter.findUnique.mockResolvedValue(null);
    mockPrisma.chapter.createMany.mockResolvedValue({ count: 1 });
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
    const { problems, notes } = await prepareSettings(mockPrisma as never, LEIPZIG_ENV);
    expect(problems).toEqual([]);
    expect(notes.join()).toContain("imported");
  });

  it("names variables that no longer have an effect, without their values", async () => {
    mockPrisma.chapter.findUnique.mockResolvedValue(stored(LEIPZIG_ENV));
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
    const { problems, notes } = await prepareSettings(mockPrisma as never, { ...LEIPZIG_ENV, CONTACT_EMAIL: "new@example.org" });
    expect(problems).toEqual([]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/: CONTACT_EMAIL$/);
    expect(mockPrisma.chapter.createMany).not.toHaveBeenCalled();
  });

  it("says nothing when the variables still match", async () => {
    mockPrisma.chapter.findUnique.mockResolvedValue(stored(LEIPZIG_ENV));
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(stored(LEIPZIG_ENV));
    expect(await prepareSettings(mockPrisma as never, LEIPZIG_ENV)).toEqual({ problems: [], notes: [] });
  });

  it("names variables that serve as defaults", async () => {
    const settings = stored(LEIPZIG_ENV, { teamNames: null });
    mockPrisma.chapter.findUnique.mockResolvedValue(settings);
    mockPrisma.chapter.findUniqueOrThrow.mockResolvedValue(settings);
    const { notes } = await prepareSettings(mockPrisma as never, LEIPZIG_ENV);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/: ORG_TEAM_NAMES$/);
  });
});

describe("getChapterSettings", () => {
  const load = () => vi.importActual<typeof import("@/lib/chapter-settings")>("@/lib/chapter-settings");

  beforeEach(async () => {
    vi.useFakeTimers();
    (await load()).forgetChapterSettings();
    // The platform defaults of the machine must not count: Coolify can pass the
    // variables of the server to the Docker build, which runs the tests
    for (const name of Object.values(SETTING_VARIABLES)) vi.stubEnv(name, "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("reads the database at most once a minute, and again after a change", async () => {
    const { getChapterSettings, forgetChapterSettings } = await load();
    mockPrisma.chapter.findUnique.mockResolvedValue(stored(BERLIN_MITTE_ENV));
    expect(await getChapterSettings()).toEqual(BERLIN_MITTE);
    await getChapterSettings();
    expect(mockPrisma.chapter.findUnique).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_001);
    await getChapterSettings();
    expect(mockPrisma.chapter.findUnique).toHaveBeenCalledTimes(2);
    forgetChapterSettings();
    await getChapterSettings();
    expect(mockPrisma.chapter.findUnique).toHaveBeenCalledTimes(3);
  });

  it("keeps the last settings during an outage of the database", async () => {
    const { getChapterSettings } = await load();
    mockPrisma.chapter.findUnique.mockResolvedValueOnce(stored(BERLIN_MITTE_ENV));
    await getChapterSettings();
    vi.advanceTimersByTime(60_001);
    mockPrisma.chapter.findUnique.mockRejectedValueOnce(new Error("down"));
    expect((await getChapterSettings()).fullName).toBe(BERLIN_MITTE.fullName);
  });

  it("fails without settings instead of showing another chapter", async () => {
    const { getChapterSettings } = await load();
    mockPrisma.chapter.findUnique.mockResolvedValue(null);
    await expect(getChapterSettings()).rejects.toThrow("no chapter");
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
