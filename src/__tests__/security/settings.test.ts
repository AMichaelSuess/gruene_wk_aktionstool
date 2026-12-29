/**
 * /api/chapter: the settings of the chapter. Who may call it is tested in
 * route-access.test.ts and platform-admin.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetChapterSettings } from "@/lib/chapter-settings";
import { FIRST_CHAPTER_ID, readChapterVariables, SETTING_VARIABLES } from "@/lib/chapter-import";
import { BERLIN_MITTE_ENV } from "../chapter-fixtures";
import { ADMIN_SESSION, createJsonRequest, mockAuth } from "./helpers";
import { person } from "../people";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
const mockPrisma = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
const db = {
  user: mockModel("user", "findUnique"),
  chapter: mockModel("chapter", "findUniqueOrThrow", "update"),
} satisfies MockClient;
Object.assign(mockPrisma, db);

const read = readChapterVariables(BERLIN_MITTE_ENV);
if (!read.ok) throw new Error(read.problems.join());
const STORED = { id: FIRST_CHAPTER_ID, createdAt: new Date(), updatedAt: new Date(), ...read.settings };

const NO_OFFICER = {
  dpoName: null, dpoStreet: null, dpoPostalCode: null, dpoCity: null, dpoEmail: null, dpoPhone: null, dpoContactUrl: null,
};

beforeEach(async () => {
  vi.clearAllMocks();
  await mockAuth(ADMIN_SESSION);
  db.user.findUnique.mockResolvedValue(person({ role: "ADMIN", platformAdmin: true }));
  db.chapter.findUniqueOrThrow.mockResolvedValue(STORED);
  db.chapter.update.mockResolvedValue(STORED);
  // The platform defaults of the machine must not decide what is missing
  for (const name of Object.values(SETTING_VARIABLES)) vi.stubEnv(name, "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function get() {
  const { GET } = await import("@/app/api/chapter/route");
  const data = await jsonOf(await GET());
  if (!("settings" in data)) throw new Error("no settings");
  return data;
}

async function put(changes: Record<string, unknown>) {
  const { PUT } = await import("@/app/api/chapter/route");
  const { settings } = await get();
  return PUT(createJsonRequest("/api/chapter", { ...settings, ...changes }, "PUT"));
}

describe("GET", () => {
  it("returns the settings the way PUT takes them", async () => {
    const { settings } = await get();
    expect(settings).toMatchObject({ fullName: STORED.fullName, privacyPolicyDate: "2026-03", theme: null });
    expect((await put({})).status).toBe(200);
    expect(db.chapter.update.mock.calls[0][0].data).toEqual(read.settings);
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
    [{ mapLatitude: null }, "mapLatitude", "required"],
    [{ dpoCity: null }, "dpoCity", "required"],
    [{ senderAddress: "nobody" }, "senderAddress", "invalidEmail"],
    [{ smtpProfile: "LEIPZIG" }, "senderAddress", "required"],
    [{ smtpProfile: "a b", senderAddress: "a@example.org" }, "smtpProfile", "unknownSmtpProfile"],
    [{ smtpProfile: "LEIPZIG", senderAddress: "a@example.org" }, "smtpProfile", "unknownSmtpProfile"],
  ])("refuses %o", async (changes, field, rule) => {
    const res = await put(changes);
    expect(res.status).toBe(400);
    expect(await jsonOf(res)).toMatchObject({ code: "validation", issues: [{ field, rule }] });
    expect(db.chapter.update).not.toHaveBeenCalled();
    expect(forgetChapterSettings).not.toHaveBeenCalled();
  });

  it("takes the name of a mail server that is set up", async () => {
    vi.stubEnv("SMTP_PROFILE_LEIPZIG_HOST", "smtp.example.org");
    expect((await put({ smtpProfile: "LEIPZIG", senderAddress: "a@example.org" })).status).toBe(200);
  });

  it("refuses to empty a setting without a default, or the server could not start again", async () => {
    const res = await put({ ...NO_OFFICER, teamNames: null });
    expect(await jsonOf(res)).toMatchObject({ issues: [{ field: "dpoName", rule: "required" }, { field: "teamNames", rule: "required" }] });
    vi.stubEnv("ORG_TEAM_NAMES", "Euer Team");
    expect((await put({ teamNames: null })).status).toBe(200);
  });
});
