/**
 * Import of the chapter settings from environment variables on the first
 * start (src/lib/chapter-import.ts)
 */
import { beforeEach, describe, expect, it } from "vitest";
import { FIRST_CHAPTER_ID, importChapterSettings, readChapterVariables, type Env } from "@/lib/chapter-import";
import type { PrismaClient } from "@prisma/client";
import { mockModel } from "../prisma-mock";
import { BERLIN_MITTE_ENV, LEIPZIG_ENV } from "../chapter-fixtures";

const without = (env: Env, ...names: string[]): Env =>
  Object.fromEntries(Object.entries(env).filter(([name]) => !names.includes(name)));

function settingsOf(env: Env) {
  const read = readChapterVariables(env);
  if (!read.ok) throw new Error(read.problems.join("\n"));
  return read.settings;
}

function problemsOf(env: Env): string[] {
  const read = readChapterVariables(env);
  return read.ok ? [] : read.problems;
}

/** The same values under the names from before December 2026, as in Coolify */
const FORMER: Record<string, string> = {
  NEXT_PUBLIC_DISTRICT_LABEL: "NEXT_PUBLIC_WAHLKREIS_LABEL",
  NEXT_PUBLIC_DISTRICT_LABEL_PLURAL: "NEXT_PUBLIC_WAHLKREIS_LABEL_PLURAL",
  NEXT_PUBLIC_DISTRICT_LABEL_SHORT: "NEXT_PUBLIC_WAHLKREIS_LABEL_SHORT",
  NEXT_PUBLIC_DISTRICT_NUMBERS: "NEXT_PUBLIC_WAHLKREIS_NUMMERN",
  IMPRINT_URL: "IMPRESSUM_URL",
  PRIVACY_POLICY_DATE: "DATENSCHUTZ_STAND",
};
const formerName = (name: string) =>
  FORMER[name] ?? name.replace(/^SUPERVISORY_AUTHORITY_/, "AUFSICHT_").replace(/^DPO_/, "DSB_");
const withFormerNames = (env: Env): Env =>
  Object.fromEntries(Object.entries(env).map(([name, value]) => [formerName(name), value]));

describe("reading the variables", () => {
  it("Leipzig: city districts without numbers, emerald theme", () => {
    expect(settingsOf(LEIPZIG_ENV)).toEqual({
      shortName: "B90/GRÜNE Leipzig",
      fullName: "BÜNDNIS 90/DIE GRÜNEN Leipzig",
      legalName: "BÜNDNIS 90/DIE GRÜNEN Kreisverband Leipzig",
      responsibleBody: "Kreisvorstand BÜNDNIS 90/DIE GRÜNEN Leipzig",
      subtitle: "Wahlkampfteam",
      senderName: "BÜNDNIS 90/DIE GRÜNEN Leipzig",
      senderAddress: null,
      smtpProfile: null,
      contactEmail: "info@gruene-leipzig.de",
      websiteUrl: "gruene-leipzig.de",
      imprintUrl: "https://gruene-leipzig.de/impressum/",
      addressStreet: "Hohe Straße 58",
      addressPostalCode: "04107",
      addressCity: "Leipzig",
      // Not set, so the city of the address
      geocodingCity: "Leipzig",
      mapLatitude: 51.3397,
      mapLongitude: 12.3731,
      mapZoom: 12,
      supervisoryAuthorityName: "Sächsische Datenschutz- und Transparenzbeauftragte",
      supervisoryAuthorityStreet: "Maternistraße 17",
      supervisoryAuthorityPostalCode: "01067",
      supervisoryAuthorityCity: "Dresden",
      supervisoryAuthorityPhone: "+49 351 85471-101",
      supervisoryAuthorityEmail: "post@sdtb.sachsen.de",
      supervisoryAuthorityUrl: "https://www.datenschutz.sachsen.de",
      dpoName: "Vetter Consulting",
      dpoStreet: "Oschatzer Str. 46",
      dpoPostalCode: "01127",
      dpoCity: "Dresden",
      dpoEmail: null,
      dpoPhone: null,
      dpoContactUrl: "https://gruene-sachsen.de/datenschutz/anfrage-zum-datenschutz/",
      teamNames: "Euer Wahlkampfteam",
      theme: "EMERALD",
      defaultLanguage: null,
      heroTitleDe: null,
      heroTitleEn: null,
      heroTextDe: null,
      heroTextEn: null,
      districtType: "CITY_DISTRICT",
      showDistrictNumbers: false,
      privacyPolicyDate: new Date("2026-10-01T00:00:00Z"),
      embedDomains: [],
    });
  });

  it("Berlin-Mitte: what isn't set stays empty and gets the default", () => {
    expect(settingsOf(BERLIN_MITTE_ENV)).toMatchObject({
      fullName: "BÜNDNIS 90/DIE GRÜNEN Berlin-Mitte",
      districtType: null,
      showDistrictNumbers: null,
      theme: null,
      heroTitleDe: null,
      privacyPolicyDate: new Date("2026-03-01T00:00:00Z"),
    });
  });

  it.each([
    ["Leipzig", LEIPZIG_ENV],
    ["Berlin-Mitte", BERLIN_MITTE_ENV],
  ])("%s: the former names give the same settings", (_, env) => {
    const former = withFormerNames(env);
    expect(Object.keys(former)).toContain("DSB_NAME");
    expect(Object.keys(former)).not.toContain("DPO_NAME");
    expect(settingsOf(former)).toEqual(settingsOf(env));
  });

  it("the new name wins over the former one, unless it is empty", () => {
    expect(settingsOf({ ...LEIPZIG_ENV, "DSB_NAME": "Old" }).dpoName).toBe("Vetter Consulting");
    expect(settingsOf({ ...LEIPZIG_ENV, DPO_NAME: " ", "DSB_NAME": "Old" }).dpoName).toBe("Old");
  });

  it("GEOCODING_CITY wins over the city of the address", () => {
    expect(settingsOf({ ...LEIPZIG_ENV, GEOCODING_CITY: "Markkleeberg" }).geocodingCity).toBe("Markkleeberg");
  });

  it("splits several embed domains and drops a trailing slash", () => {
    const env = { ...LEIPZIG_ENV, ALLOWED_EMBED_DOMAIN: "https://gruene-leipzig.de/ https://*.example.org" };
    expect(settingsOf(env).embedDomains).toEqual(["https://gruene-leipzig.de", "https://*.example.org"]);
  });
});

describe("a missing required value", () => {
  const OPTIONAL = [
    "NEXT_PUBLIC_DISTRICT_LABEL", "NEXT_PUBLIC_DISTRICT_LABEL_PLURAL", "NEXT_PUBLIC_DISTRICT_LABEL_SHORT",
    "NEXT_PUBLIC_DISTRICT_NUMBERS", "NEXT_PUBLIC_THEME",
  ];

  it.each(Object.keys(LEIPZIG_ENV).filter((name) => !OPTIONAL.includes(name)))("%s is named", (name) => {
    const problems = problemsOf(without(LEIPZIG_ENV, name));
    expect(problems.join("\n")).toMatch(new RegExp(name === "DPO_CONTACT_URL" ? "DPO_EMAIL" : name));
  });

  it("without any variable, every problem is listed at once", () => {
    const problems = problemsOf({});
    expect(problems).toContain("NEXT_PUBLIC_ORG_FULL_NAME is required");
    expect(problems).toContain("DPO_NAME is required");
    expect(problems).toContain("ORG_TEAM_NAMES is required");
    expect(problems).toContain("PRIVACY_POLICY_DATE is required");
    expect(new Set(problems).size).toBe(problems.length);
  });

  it("nothing falls back to Berlin-Mitte", () => {
    expect(problemsOf(without(LEIPZIG_ENV, "DPO_NAME"))).toEqual(["DPO_NAME is required"]);
  });
});

describe("a value the app can't read", () => {
  it.each([
    ["NEXT_PUBLIC_DISTRICT_LABEL", "Region"],
    ["NEXT_PUBLIC_DISTRICT_LABEL_PLURAL", "Regionen"],
    ["NEXT_PUBLIC_DISTRICT_LABEL_SHORT", "SBZ"],
  ])("unknown label in %s", (name, value) => {
    const problems = problemsOf({ ...LEIPZIG_ENV, [name]: value });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("NEXT_PUBLIC_DISTRICT_LABEL");
    expect(problems[0]).toContain('"Wahlkreis" / "Wahlkreise" / "WK" or "Stadtbezirk" / "Stadtbezirke" / "Stadtbezirk"');
  });

  it("names the former variable if that is the one set", () => {
    const [problem] = problemsOf({ ...withFormerNames(LEIPZIG_ENV), "NEXT_PUBLIC_WAHLKREIS_LABEL": "Region" });
    expect(problem).toContain("NEXT_PUBLIC_WAHLKREIS_LABEL");
  });

  it.each(["Herbst 2026", "10/2026", "15. Oktober 2026", "2026-13", "Oktober"])("unreadable date: %s", (value) => {
    expect(problemsOf({ ...LEIPZIG_ENV, PRIVACY_POLICY_DATE: value })).toEqual([
      'PRIVACY_POLICY_DATE must be a month and year like "Oktober 2026" or "2026-10"',
    ]);
  });

  it.each([
    ["2026-10", "2026-10-01"],
    ["märz 2027", "2027-03-01"],
    // Umlaut as two characters, as some systems store it
    ["März 2027".normalize("NFD"), "2027-03-01"],
  ])("readable date: %s", (value, day) => {
    expect(settingsOf({ ...LEIPZIG_ENV, PRIVACY_POLICY_DATE: value }).privacyPolicyDate).toEqual(new Date(day));
  });

  it.each([
    ["NEXT_PUBLIC_THEME", "blue"],
    ["NEXT_PUBLIC_MAP_CENTER", "Leipzig"],
    ["NEXT_PUBLIC_MAP_CENTER", "50.1"],
    ["NEXT_PUBLIC_MAP_CENTER", "151,12"],
    ["NEXT_PUBLIC_MAP_ZOOM", "near"],
    ["NEXT_PUBLIC_MAP_ZOOM", "40"],
    ["NEXT_PUBLIC_DISTRICT_NUMBERS", "maybe"],
    ["CONTACT_EMAIL", "info"],
    ["WEBSITE_URL", "example.org\r\nX: y"],
    // Would run code when clicked
    ["IMPRINT_URL", "javascript:alert(1)"],
    ["DPO_CONTACT_URL", "javascript:alert(1)//https://example.org"],
    // Would add a directive to the Content Security Policy
    ["ALLOWED_EMBED_DOMAIN", "https://example.org;script-src"],
    ["ALLOWED_EMBED_DOMAIN", "*"],
    ["ALLOWED_EMBED_DOMAIN", "http://example.org"],
  ])("%s = %s is refused without repeating the value", (name, value) => {
    const problems = problemsOf({ ...LEIPZIG_ENV, [name]: value });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(name);
    expect(problems[0]).not.toContain(value);
  });
});

describe("importing at the start", () => {
  const chapter = mockModel("chapter", "count", "updateMany");
  const client = { chapter } as unknown as Pick<PrismaClient, "chapter">;

  beforeEach(() => {
    chapter.count.mockReset().mockResolvedValue(1);
    chapter.updateMany.mockReset().mockResolvedValue({ count: 1 });
  });

  it("first start: stores the settings for the first chapter", async () => {
    expect(await importChapterSettings(client, LEIPZIG_ENV)).toMatchObject({ result: "imported" });
    const [{ where, data }] = chapter.updateMany.mock.calls[0];
    expect(data).toEqual({ ...settingsOf(LEIPZIG_ENV), status: "LIVE" });
    // Never overwrites what another container has just stored
    expect(where).toEqual({ id: FIRST_CHAPTER_ID, status: "DRAFT", shortName: null });
  });

  it("second start: changes nothing, whatever the variables say", async () => {
    chapter.count.mockResolvedValue(0);
    expect(await importChapterSettings(client, BERLIN_MITTE_ENV)).toEqual({ result: "exists" });
    expect(await importChapterSettings(client, {})).toEqual({ result: "exists" });
    expect(chapter.updateMany).not.toHaveBeenCalled();
  });

  it("two starts at the same time: the first one wins", async () => {
    chapter.updateMany.mockResolvedValue({ count: 0 });
    expect(await importChapterSettings(client, LEIPZIG_ENV)).toEqual({ result: "exists" });
  });

  it("stores nothing if a value is missing", async () => {
    const result = await importChapterSettings(client, without(LEIPZIG_ENV, "CONTACT_EMAIL"));
    expect(result).toEqual({ result: "failed", problems: ["CONTACT_EMAIL is required"] });
    expect(chapter.updateMany).not.toHaveBeenCalled();
  });
});
