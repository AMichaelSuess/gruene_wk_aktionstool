/**
 * Which language an email is written in: the one saved in the account, then
 * the one of the page used to sign up, then the default of the chapter. A
 * login link follows the page it was requested from.
 */
import type { Language } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/i18n/locales";
import { getChapterSettings } from "@/lib/chapter-settings";
import { FIRST_CHAPTER_ID } from "@/lib/chapter-import";
import type { Account } from "@/lib/members";
import type { Email } from "@/lib/email-templates";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { person } from "../people";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";
import { ADMIN_SESSION, createJsonRequest, createRequest, mockAuth } from "../security/helpers";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn(async () => null) }));
vi.mock("@/lib/credentials", () => ({ trustedAccount: vi.fn(async () => null) }));

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "update", "updateMany"),
  signup: mockModel("signup", "create", "findMany"),
  user: mockModel("user", "findMany", "findUnique"),
  emailLog: mockModel("emailLog", "findMany"),
  loginToken: mockModel("loginToken", "create"),
  accountToken: mockModel("accountToken", "create"),
  passwordToken: mockModel("passwordToken", "create", "deleteMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const sendEmail = vi.fn<(mail: Email & { to: string; attachments?: { content: string }[] }) => Promise<boolean>>();
vi.mock("@/lib/email", () => ({ sendEmail }));

const ACTION = {
  id: "action-1",
  title: "Infostand",
  description: null,
  date: new Date("2099-12-10T00:00:00Z"),
  startTime: "10:00",
  endTime: "12:00",
  address: "Markt 1, Berlin",
  latitude: 52.5,
  longitude: 13.4,
  category: "INFO_STAND",
  districtId: null,
  status: "ACTIVE",
  contactName: "Erna Kontakt",
  contactEmail: "erna@example.org",
  contactPhone: "030 1234567",
  createdById: "admin-1",
  maxParticipants: null,
  teams: [],
  _count: { signups: 0 },
} satisfies MockRow<"action">;

const signup = (name: string, locale: Language | null) =>
  ({ email: `${name}@example.org`, firstName: name, cancelToken: `token-${name}`, locale }) satisfies MockRow<"signup">;

/** Accounts with a saved language */
function accounts(languages: Record<string, Language>) {
  mockPrisma.user.findMany.mockResolvedValue(
    Object.entries(languages).map(([name, locale]) => ({ email: `${name}@example.org`, locale }))
  );
}

/** Address → language of the email it got. The parts of the email must agree with it. */
function sentIn(): Record<string, Locale> {
  return Object.fromEntries(
    sendEmail.mock.calls.map(([mail]) => {
      expect(mail.html).toContain(`<html lang="${mail.locale}">`);
      const other = mail.locale === "de" ? "en" : "de";
      expect(mail.html).not.toContain(`/${other}/`);
      return [mail.to.split("@")[0], mail.locale];
    })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", "test-cron-secret-0123456789abcdef");
  vi.mocked(getChapterSettings).mockResolvedValue(BERLIN_MITTE);
  sendEmail.mockResolvedValue(true);
  accounts({});
  mockPrisma.emailLog.findMany.mockResolvedValue([]);
  mockPrisma.user.findUnique.mockResolvedValue(null);
});

const cron = (name: string) =>
  createRequest(`/api/cron/${name}`, { method: "POST", headers: { Authorization: "Bearer test-cron-secret-0123456789abcdef" } });
const params = { params: Promise.resolve({ id: ACTION.id }) };

describe("emails about a signup", () => {
  const SIGNUPS = [signup("saved", "EN"), signup("signup", "EN"), signup("neither", null)];

  async function cancel() {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue({ ...ACTION, signups: SIGNUPS });
    mockPrisma.action.updateMany.mockResolvedValue({ count: 1 });
    const { POST } = await import("@/app/api/actions/[id]/cancel/route");
    expect((await POST(createRequest("/api/actions/action-1/cancel", { method: "POST" }), params)).status).toBe(200);
  }

  it("account before signup before the default of the chapter", async () => {
    accounts({ saved: "DE" });
    await cancel();
    expect(sentIn()).toEqual({ saved: "de", signup: "en", neither: "de" });
  });

  it("the default of the chapter counts only for those without a language", async () => {
    vi.mocked(getChapterSettings).mockResolvedValue({ ...BERLIN_MITTE, defaultLocale: "en" });
    accounts({ saved: "DE" });
    await cancel();
    expect(sentIn()).toEqual({ saved: "de", signup: "en", neither: "en" });
  });

  it("everyone still gets their email if the accounts can't be read", async () => {
    mockPrisma.user.findMany.mockRejectedValue(new Error("connection lost"));
    await cancel();
    expect(sentIn()).toEqual({ saved: "en", signup: "en", neither: "de" });
  });

  it("a change names the fields and dates in the language of each person", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue({ ...ACTION, signups: [signup("mia", "DE"), signup("max", "EN")] });
    mockPrisma.action.update.mockResolvedValue({ ...ACTION, date: new Date("2099-12-11T00:00:00Z") });
    const { PUT } = await import("@/app/api/actions/[id]/route");
    const { id: _id, teams: _teams, _count, status: _status, createdById: _by, ...fields } = ACTION;
    const res = await PUT(createJsonRequest("/api/actions/action-1", { ...fields, date: "2099-12-11", startTime: "11:00" }, "PUT"), params);
    expect(res.status).toBe(200);
    expect(sentIn()).toEqual({ mia: "de", max: "en" });
    const [german, english] = sendEmail.mock.calls.map(([mail]) => mail.html);
    for (const text of ["Datum", "10. Dezember 2099", "11. Dezember 2099", "Startzeit"]) expect(german).toContain(text);
    for (const text of ["Date", "10 December 2099", "11 December 2099", "Start time"]) expect(english).toContain(text);
  });

  it("a change to a cancelled action is announced to nobody and doesn't bring it back", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue({ ...ACTION, status: "CANCELLED", signups: [signup("mia", "DE")] });
    mockPrisma.action.update.mockResolvedValue({ ...ACTION, status: "CANCELLED" });
    const { PUT } = await import("@/app/api/actions/[id]/route");
    const { id: _id, teams: _teams, _count, status: _status, createdById: _by, ...fields } = ACTION;
    const res = await PUT(createJsonRequest("/api/actions/action-1", { ...fields, date: "2099-12-11" }, "PUT"), params);
    expect(res.status).toBe(200);
    expect(mockPrisma.action.update.mock.calls[0][0].data.status).toBe("CANCELLED");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("a reminder for several actions follows the newest signup that has a language", async () => {
    // As the database returns them, the newest last
    mockPrisma.signup.findMany.mockResolvedValue(
      [signup("mia", "DE"), signup("mia", "EN"), signup("max", "EN"), signup("max", null)].map((s) => ({ ...s, action: ACTION }))
    );
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      const { POST } = await import("@/app/api/cron/send-reminders/route");
      const run = POST(cron("send-reminders"));
      await vi.runAllTimersAsync();
      expect((await run).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
    expect(mockPrisma.signup.findMany.mock.calls[0][0]?.orderBy).toEqual({ createdAt: "asc" });
    expect(sentIn()).toEqual({ mia: "en", max: "en" });
  });

  it.each([
    ["en", "EN", "en"],
    ["de", "DE", "de"],
    // A page from before the app had languages, and nonsense
    [undefined, null, "de"],
    ["fr", null, "de"],
  ])("a signup on a page in %s is saved as %s and confirmed in %s", async (locale, language, expected) => {
    mockPrisma.action.findUnique.mockResolvedValue(ACTION);
    mockPrisma.signup.create.mockResolvedValue({});
    const { POST } = await import("@/app/api/signups/route");
    const person = { firstName: "Mia", lastName: "Muster", email: "mia@example.org", phone: "030123456", privacy: true };
    expect((await POST(createJsonRequest("/api/signups", { ...person, actionIds: ["action-1"], locale }))).status).toBe(200);
    expect(mockPrisma.signup.create.mock.calls[0][0].data.locale).toBe(language);
    await vi.waitFor(() => expect(sentIn()).toEqual({ mia: expected }));
    const [{ html, attachments }] = sendEmail.mock.calls[0];
    expect(html).toContain(`/${expected}/login/create-account#token=`);
    expect(attachments?.[0].content).toContain(`//${expected.toUpperCase()}`);
  });

  it("the confirmation follows the account, not the page", async () => {
    accounts({ mia: "DE" });
    mockPrisma.action.findUnique.mockResolvedValue(ACTION);
    mockPrisma.signup.create.mockResolvedValue({});
    const { POST } = await import("@/app/api/signups/route");
    const person = { firstName: "Mia", lastName: "Muster", email: "mia@example.org", phone: "030123456", privacy: true };
    await POST(createJsonRequest("/api/signups", { ...person, actionIds: ["action-1"], locale: "en" }));
    await vi.waitFor(() => expect(sentIn()).toEqual({ mia: "de" }));
  });
});

describe("other emails", () => {
  it.each(["de", "en"] as const)("a login link requested on a page in %s stays in this language", async (locale) => {
    // The other language is saved in the account
    mockPrisma.user.findUnique.mockResolvedValue(person({ id: locale, email: "mia@example.org", role: "VOLUNTEER", locale: locale === "de" ? "EN" : "DE" }));
    const { POST } = await import("@/app/api/login-links/route");
    await POST(createJsonRequest("/api/login-links", { email: "mia@example.org", locale }));
    await vi.waitFor(() => expect(sentIn()).toEqual({ mia: locale }));
    expect(sendEmail.mock.calls[0][0].html).toContain(`/${locale}/login/confirm#token=`);
  });

  it.each([
    ["EN", "en"],
    [null, "de"],
  ] as const)("a password link and the notice follow the account (%s)", async (locale, expected) => {
    const account = person({ id: "u1", email: "erna@example.org", firstName: "Erna", role: "EXPERT", password: null, sessionVersion: 0, mustChangePassword: true, locale });
    const { asMember } = await import("@/lib/members");
    const user = asMember(account as unknown as Account, FIRST_CHAPTER_ID)!;
    const { sendPasswordChangedNotice, sendPasswordLink } = await import("@/lib/password-link");
    expect(await sendPasswordLink(user, "admin-1")).toBe(true);
    await sendPasswordChangedNotice(user);
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(sentIn()).toEqual({ erna: expected });
  });

  it("the daily summary follows the account of the contact person", async () => {
    accounts({ erna: "EN" });
    mockPrisma.signup.findMany.mockResolvedValue([{ ...signup("mia", "DE"), lastName: "Muster", actionId: "action-1", action: ACTION }]);
    mockPrisma.action.findMany.mockResolvedValue([]);
    const { POST } = await import("@/app/api/cron/daily-summary/route");
    await POST(cron("daily-summary"));
    expect(sentIn()).toEqual({ erna: "en" });
  });
});
