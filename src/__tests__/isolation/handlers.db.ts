/**
 * No data crosses chapters: calls every handler in chapter A with the IDs of
 * chapter B, as every role, on a real database. Nothing of B may appear in the
 * answer or in an email, and nothing in B may change. handlers.ts lists the calls.
 *
 * The strongest visitor is the person who belongs to both chapters: the expert here
 * is a member of a team in each and has created an action in each.
 */
import path from "node:path";
import type { PrismaClient, Role as DatabaseRole } from "@prisma/client";
import ExcelJS from "exceljs";
import { NextRequest } from "next/server";
import type { Session } from "next-auth";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { BERLIN_MITTE_ENV, PLATFORM_ENV } from "../chapter-fixtures";
import { FIRST_CHAPTER_ID, readChapterVariables, SETTING_VARIABLES } from "@/lib/chapter-import";
import { hashToken } from "@/lib/login-link";
import { HANDLERS, type Call, type Role, type Rows } from "./handlers";

const mails: string[] = [];
const background: Promise<unknown>[] = [];
let session: Session | null = null;

vi.mock("@/lib/auth", () => ({ auth: () => Promise.resolve(session), handlers: {} }));
const findCity = vi.hoisted(() => vi.fn<() => Promise<object | null>>(async () => ({ latitude: 51, longitude: 12, zoom: 12, name: "Found" })));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: () => Promise.resolve(null), findCity }));
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: (mail: unknown) => Promise.resolve(void mails.push(JSON.stringify(mail))) }) },
}));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined, set: () => undefined }),
  headers: () => Promise.resolve(new Headers({ host: "a.example.org" })),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (work: () => Promise<unknown>) => void background.push(work()),
}));

const CHAPTER = { A: FIRST_CHAPTER_ID, B: "0197a000-0000-7000-8000-0000000000bb" };
type Name = keyof typeof CHAPTER;
const NOW = new Date("2027-03-10T12:00:00Z");
const TABLES = ["teams", "districts", "actions", "signups", "email_logs", "action_statistics", "user_teams", "action_teams", "action_statistic_teams", "memberships", "login_tokens", "account_tokens", "password_tokens"];

/** Different in every row, readable in failures: …-00000000b003 */
const uuid = (chapter: Name | "0", number: number) =>
  `0197a000-0000-7000-8000-00000000${chapter.toLowerCase()}${String(number).padStart(3, "0")}`;

const rows = (c: Name): Rows => ({
  district: uuid(c, 1),
  team: uuid(c, 2),
  teamName: `Team ${c}-DATA`,
  emptyTeam: uuid(c, 3),
  action: uuid(c, 4),
  signup: uuid(c, 5),
  cancelToken: `${c}-DATA-cancel-token`,
  user: uuid(c, 6),
  email: `only-${c.toLowerCase()}@example.org`,
  loginToken: `${c}-login-token`,
  accountToken: `${c}-account-token`,
  passwordToken: `${c}-password-token`,
  joinToken: `${c}-join-token`,
});

// In both chapters
const PERSON = { admin: uuid("0", 1), platformAdmin: uuid("0", 2), expert: uuid("0", 3), volunteer: uuid("0", 4) };
const emailOf = (role: string) => `${role.toLowerCase()}@both.example.org`;

const roleOf = (name: string): DatabaseRole => (name === "expert" ? "EXPERT" : name === "volunteer" ? "VOLUNTEER" : "ADMIN");
/** Someone who belongs to this chapter only */
const accountOf = (c: Name) => ({ id: rows(c).user, email: `expert@${c.toLowerCase()}.example.org`, firstName: `${c}-ACCOUNT` });

let prisma: PrismaClient;

beforeAll(async () => {
  for (const name of Object.values(SETTING_VARIABLES)) vi.stubEnv(name, "");
  for (const [name, value] of Object.entries(PLATFORM_ENV)) vi.stubEnv(name, value);
  vi.stubEnv("NEXTAUTH_SECRET", "s".repeat(32));
  vi.stubEnv("CRON_SECRET", "c".repeat(32));
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  // The jobs wait 25 seconds and more between two emails
  const realTimeout = globalThis.setTimeout;
  vi.stubGlobal("setTimeout", (work: () => void, ms = 0) => realTimeout(work, ms >= 25_000 ? 0 : ms));
  ({ prisma } = await import("@/lib/db"));
});

afterAll(() => prisma.$disconnect());

async function seedChapter(c: Name) {
  const chapterId = CHAPTER[c];
  const r = rows(c);
  const text = (value: string) => `${value} ${c}-DATA`;
  const read = readChapterVariables({ ...BERLIN_MITTE_ENV, EMAIL_FROM_NAME: text("Sender"), NEXT_PUBLIC_ORG_SHORT_NAME: text("Chapter"), CONTACT_EMAIL: `contact-${c.toLowerCase()}@example.org` });
  if (!read.ok) throw new Error(read.problems.join());
  await prisma.chapter.create({
    data: { id: chapterId, status: "LIVE", ...read.settings, domains: { create: { hostname: `${c.toLowerCase()}.example.org`, isPrimary: true } } },
  });
  await prisma.membership.createMany({
    data: [...Object.entries(PERSON).map(([name, userId]) => ({ chapterId, userId, role: roleOf(name) })), { chapterId, userId: r.user, role: "EXPERT" }],
  });
  // The same number in both
  await prisma.district.create({ data: { id: r.district, chapterId, number: 1, name: text("District") } });
  await prisma.team.createMany({ data: [{ id: r.team, chapterId, name: r.teamName, districtId: r.district }, { id: r.emptyTeam, chapterId, name: text("Empty team") }] });
  await prisma.userTeam.createMany({ data: [PERSON.expert, r.user].map((userId) => ({ chapterId, userId, teamId: r.team })) });
  const details = {
    chapterId,
    description: text("Description"),
    startTime: "10:00",
    endTime: "12:00",
    address: text("Street"),
    contactName: text("Contact"),
    contactEmail: "contact@both.example.org",
    contactPhone: "030 123456",
    createdById: PERSON.expert,
    districtId: r.district,
    teams: { create: [{ teamId: r.team }] },
  };
  await prisma.action.create({ data: { ...details, id: r.action, title: text("Action"), date: new Date("2027-03-11") } });
  // Due for the clean-up
  const past = uuid(c, 7);
  await prisma.action.create({ data: { ...details, id: past, title: text("Past action"), date: new Date("2027-01-01") } });
  const signup = { chapterId, lastName: text("Signup"), phone: "0170 1", createdAt: NOW };
  await prisma.signup.createMany({
    data: [
      { ...signup, id: r.signup, actionId: r.action, firstName: "Vera", email: emailOf("volunteer"), cancelToken: r.cancelToken },
      { ...signup, id: uuid(c, 8), actionId: r.action, firstName: "Only", email: r.email, cancelToken: `${c}-DATA-2` },
      { ...signup, id: uuid(c, 9), actionId: past, firstName: "Past", email: r.email, cancelToken: `${c}-DATA-3` },
    ],
  });
  await prisma.emailLog.createMany({
    data: [
      { chapterId, type: "UNSUBSCRIBE", recipientEmail: r.email, actionId: r.action, status: `UNSUBSCRIBED: ${text("Gone")}`, sentAt: NOW },
      { chapterId, type: "CONFIRMATION", recipientEmail: r.email, status: "SENT", sentAt: new Date("2027-01-01") },
    ],
  });
  await prisma.actionStatistic.create({
    data: { chapterId, signupCount: c === "A" ? 3 : 7777, actionDate: new Date("2026-06-01"), districtId: r.district, teams: { create: [{ teamId: r.team }] } },
  });
  const token = { chapterId, email: r.email, expiresAt: new Date("2099-01-01") };
  await prisma.loginToken.create({ data: { ...token, tokenHash: hashToken(r.loginToken) } });
  await prisma.loginToken.create({ data: { ...token, email: accountOf(c === "A" ? "B" : "A").email, tokenHash: hashToken(r.joinToken) } });
  await prisma.accountToken.create({ data: { ...token, tokenHash: hashToken(r.accountToken) } });
  await prisma.passwordToken.create({ data: { chapterId, userId: r.user, sessionVersion: 0, expiresAt: token.expiresAt, tokenHash: hashToken(r.passwordToken) } });
}

/** Empties the tables, so it makes sure that this is the database made for this run */
async function reset() {
  if (process.env.DATABASE_URL !== inject("database").url) throw new Error("Not the address of the test");
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (name !== inject("database").name) throw new Error("Not the database of the test");
  // Much faster than TRUNCATE for so few rows; the tables that others refer to come last
  for (const table of ["email_logs", "action_statistics", "actions", "teams", "districts", "users", "chapter_domains", "chapters"]) {
    await prisma.$executeRawUnsafe(`DELETE FROM "${table}"`);
  }
  await prisma.user.createMany({
    data: [
      ...Object.entries(PERSON).map(([name, id]) => ({
        id,
        email: emailOf(name),
        firstName: name,
        platformAdmin: name === "platformAdmin",
        consentAt: NOW,
      })),
      accountOf("A"),
      accountOf("B"),
    ],
  });
  await seedChapter("A");
  await seedChapter("B");
  const { forgetChapterSettings } = await import("@/lib/chapter-settings");
  forgetChapterSettings();
}

/** Every row of chapter B */
const contentOfB = async () =>
  JSON.stringify(
    await Promise.all(TABLES.map((table) => prisma.$queryRawUnsafe(`SELECT t::text FROM "${table}" t WHERE "chapterId" = '${CHAPTER.B}' ORDER BY 1`)))
  );

function logIn(role: Role) {
  session =
    role === "anonymous"
      ? null
      : {
          expires: "2099-01-01",
          user: {
            id: PERSON[role],
            name: role,
            email: emailOf(role),
            role: roleOf(role),
            // Even if a session names teams of another chapter
            teamIds: role === "expert" ? [rows("A").team, rows("B").team] : [],
          },
        };
}

async function upload({ teamName, teamId }: NonNullable<Call["importFor"]>): Promise<FormData> {
  const { createTemplateExcel } = await import("@/lib/excel");
  const { getChapterSettings } = await import("@/lib/chapter-settings");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await createTemplateExcel("en", await getChapterSettings(), [{ name: "1" }])) as unknown as ExcelJS.Buffer);
  const sheet = book.worksheets[0];
  // The example row, with another team and a day in the future
  const row = sheet.getRow(2);
  sheet.getRow(1).eachCell((cell, column) => {
    // The same action twice would be a duplicate
    if (cell.value === "Title") row.getCell(column).value = `Import for ${teamName || teamId}`;
    if (cell.value === "Teams") row.getCell(column).value = teamName;
    if (cell.value === "Date") row.getCell(column).value = "01.06.2099";
  });
  const form = new FormData();
  form.set("file", new File([await book.xlsx.writeBuffer()], "actions.xlsx"));
  form.set("import", "true");
  if (teamId) form.set("teamIds", teamId);
  return form;
}

let visitor = 0;

/** Status and everything the caller and the recipients of emails get to see */
async function send(key: string, call: Call): Promise<{ status: number; seen: string }> {
  const [method, route] = key.split(" ");
  const handlers = (await import(path.join(process.cwd(), "src/app", route, "route.ts"))) as Record<
    string,
    (req: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>
  >;
  mails.length = 0;
  const response = await handlers[method](
    new NextRequest(`https://a.example.org${route}${call.query ? `?${call.query}` : ""}`, {
      method,
      // A new address each time, so no rate limit answers instead of the handler
      headers: { "x-forwarded-for": `10.0.${++visitor >> 8}.${visitor & 255}`, authorization: `Bearer ${"c".repeat(32)}` },
      body: call.importFor ? await upload(call.importFor) : call.body === undefined ? undefined : JSON.stringify(call.body),
    }),
    { params: Promise.resolve(call.params ?? {}) }
  );
  const headers = JSON.stringify([...response.headers].map(([name, value]) => [name, decodeURIComponent(value.replaceAll("+", " "))]));
  const body = Buffer.from(await response.arrayBuffer());
  let text = body.toString();
  if (response.headers.get("content-type")?.includes("spreadsheetml")) {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(body as unknown as ExcelJS.Buffer);
    text = JSON.stringify(book.model.sheets);
  }
  await Promise.all(background.splice(0));
  return { status: response.status, seen: [headers, text, ...mails].join("\n") };
}

const ROLES: Role[] = ["anonymous", "volunteer", "expert", "admin", "platformAdmin"];
// "1/2" tests every second handler; `npm run check` runs the parts at the same time, each with its own database
const [, part, parts] = /^([1-9])\/([1-9])$/.exec(process.env.ISOLATION_PART ?? "1/1") ?? [];
if (!part || part > parts) throw new Error("ISOLATION_PART must look like 1/2");
const tested = Object.entries(HANDLERS).filter((_, index) => index % Number(parts) === Number(part) - 1).flatMap(([key, handler]) => ("because" in handler ? [] : [{ key, ...handler }]));

describe.each(tested)("$key", ({ key, as, calls, shows, cancelled }) => {
  // What only reads can share its data; that B stays as it is gets checked every time
  if (key.startsWith("GET ")) beforeAll(reset);
  else beforeEach(reset);
  if (cancelled) beforeEach(() => prisma.action.updateMany({ data: { status: "CANCELLED" } }));

  it.each(ROLES)("with the IDs of another chapter, as %s", async (role) => {
    logIn(role);
    const before = await contentOfB();
    for (const call of calls(rows("B"))) {
      const { status, seen } = await send(key, call);
      const sent = JSON.stringify(call);
      expect(seen).not.toContain("B-DATA");
      // The sum of the statistics of B
      expect(seen).not.toContain("7777");
      expect(seen).not.toContain("B-ACCOUNT");
      for (const id of Object.values<string>({ ...rows("B") }).filter((value) => /^[\da-f-]{36}$/.test(value) && !sent.includes(value))) {
        expect(seen).not.toContain(id);
      }
      // Refused by a check, not by an error of the database
      expect(status, seen).toBeLessThan(500);
    }
    expect(await contentOfB()).toBe(before);
  });

  it("the same calls work with the IDs of its own chapter", async () => {
    logIn(as);
    let all = "";
    for (const call of calls(rows("A"))) {
      const { status, seen } = await send(key, call);
      expect(status, seen).toBeLessThan(400);
      all += seen;
    }
    if (shows !== false) expect(all).toContain("A-DATA");
  });
});

/** Not about single handlers, so only one of the parts runs them */
const once = { skip: part !== "1" };

describe("the database itself", once, () => {
  beforeEach(reset);

  it("refuses every reference to a row of another chapter", async () => {
    const references = await prisma.$queryRaw<{ name: string; table: string; column: string }[]>`
      SELECT c.conname AS name, c.conrelid::regclass::text AS "table", a.attname AS "column"
      FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[2]
      WHERE c.contype = 'f' AND array_length(c.conkey, 1) = 2`;
    expect(references).toHaveLength(13);
    // Otherwise the person in both chapters would be in the team or action of B twice, which another rule refuses
    await prisma.userTeam.deleteMany({ where: { chapterId: CHAPTER.B } });
    await prisma.signup.deleteMany({ where: { chapterId: CHAPTER.B } });
    for (const { name, table, column } of references) {
      const target = { districtId: "district", teamId: "team", actionId: "action", userId: "user" }[column];
      const id = target ? rows("B")[target as keyof Rows] : (await prisma.actionStatistic.findFirstOrThrow({ where: { chapterId: CHAPTER.B } })).id;
      await expect(
        prisma.$executeRawUnsafe(`UPDATE "${table}" SET "${column}" = '${id}' WHERE ctid = (SELECT ctid FROM "${table}" WHERE "chapterId" = '${CHAPTER.A}' LIMIT 1)`),
        name
      ).rejects.toThrow(name);
    }
  });

  it("has no reference between chapters without the chapter in it", async () => {
    const simple = await prisma.$queryRaw<{ name: string }[]>`
      SELECT c.conname AS name FROM pg_constraint c
      WHERE c.contype = 'f' AND array_length(c.conkey, 1) = 1
        AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attname = 'chapterId')
        AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.confrelid AND a.attname = 'chapterId')`;
    expect(simple).toEqual([]);
  });

  it("deleting an action keeps its log entries in the chapter", async () => {
    await prisma.action.delete({ where: { id: rows("A").action } });
    expect(await prisma.emailLog.findMany({ where: { type: "UNSUBSCRIBE" }, select: { chapterId: true, actionId: true } }))
      .toEqual(expect.arrayContaining([{ chapterId: CHAPTER.A, actionId: null }, { chapterId: CHAPTER.B, actionId: rows("B").action }]));
  });
});

describe("someone who belongs to another chapter", once, () => {
  beforeEach(reset);
  const account = accountOf("B");
  const inB = () => prisma.user.findUniqueOrThrow({ where: { id: account.id }, include: { memberships: { where: { chapterId: CHAPTER.B } } } });

  it("is invited like anyone else: the answer names nothing the admin did not type", async () => {
    logIn("admin");
    const before = await inB();
    const typed = { firstName: "Typed", lastName: "Name", role: "EXPERT", teamIds: [] };
    const known = await send("POST /api/users", { body: { ...typed, email: account.email } });
    const unknown = await send("POST /api/users", { body: { ...typed, email: "nobody@example.org" } });
    expect([known.status, unknown.status]).toEqual([201, 201]);
    // The email goes to the person, who may read their own name in it
    const [, answer] = known.seen.split("\n");
    expect(answer).not.toContain("B-ACCOUNT");
    const shape = (seen: string) => {
      const data = JSON.parse(seen.split("\n")[1]) as Record<string, unknown>;
      return { ...data, id: "", email: "", createdAt: "" };
    };
    expect(shape(known.seen)).toEqual(shape(unknown.seen));

    // The list shows the typed name, too, and in B nothing has changed
    expect((await send("GET /api/users", {})).seen).not.toContain("B-ACCOUNT");
    const after = await inB();
    expect(after).toMatchObject({ firstName: before.firstName, memberships: before.memberships });
  });

  it("removed from this chapter, they keep the account and everything in the other", async () => {
    logIn("admin");
    const before = await contentOfB();
    expect((await send("DELETE /api/users/[id]", { params: { id: PERSON.expert } })).status).toBe(200);
    expect(await contentOfB()).toBe(before);
    expect(await prisma.membership.findMany({ where: { userId: PERSON.expert }, select: { chapterId: true } })).toEqual([{ chapterId: CHAPTER.B }]);
    expect(await prisma.userTeam.count({ where: { userId: PERSON.expert, chapterId: CHAPTER.A } })).toBe(0);
  });

  it("only the person sees which chapters they belong to", async () => {
    logIn("volunteer");
    const { seen } = await send("GET /api/me/chapters", {});
    expect(JSON.parse(seen.split("\n")[1])).toEqual([
      { name: "Chapter A-DATA", url: "https://a.example.org/manage", current: true },
      { name: "Chapter B-DATA", url: "https://b.example.org/manage", current: false },
    ]);
  });
});

describe("the jobs, which work on every chapter", once, () => {
  beforeEach(reset);

  it.each([
    ["send-reminders", 2],
    ["daily-summary", 1],
  ])("%s: every email has the data, sender and links of one chapter", async (job, perChapter) => {
    const { status, seen } = await send(`POST /api/cron/${job}`, {});
    expect(status, seen).toBe(200);
    expect(mails).toHaveLength(2 * perChapter);
    for (const [own, other] of [["A", "B"], ["B", "A"]]) {
      const ofChapter = mails.filter((mail) => mail.includes(`Action ${own}-DATA`));
      expect(ofChapter).toHaveLength(perChapter);
      for (const mail of ofChapter) {
        expect(mail).not.toContain(`${other}-DATA`);
        expect(mail).not.toContain(`//${other.toLowerCase()}.example.org`);
        expect(mail).toContain(`//${own.toLowerCase()}.example.org`);
        expect(JSON.parse(mail)).toMatchObject({ from: { name: `Sender ${own}-DATA` }, replyTo: `contact-${own.toLowerCase()}@example.org` });
      }
    }
    // A second run finds the log entries of both and sends nothing
    await send(`POST /api/cron/${job}`, {});
    expect(mails).toEqual([]);
  });

  it("an email of one chapter doesn't replace that of the other", async () => {
    await prisma.emailLog.create({ data: { chapterId: CHAPTER.A, type: "REMINDER", recipientEmail: emailOf("volunteer"), status: "SENT", sentAt: NOW } });
    await send("POST /api/cron/send-reminders", {});
    const recipients = mails.map((mail) => JSON.parse(mail) as { to: string; from: { name: string } }).map(({ to, from }) => `${from.name} → ${to}`);
    expect(recipients.sort()).toEqual([
      `Sender A-DATA → ${rows("A").email}`,
      `Sender B-DATA → ${emailOf("volunteer")}`,
      `Sender B-DATA → ${rows("B").email}`,
    ].sort());
  });

  it("cleanup-signups: deletes what is due in each, also in an archived one, and keeps the numbers in the chapter", async () => {
    await prisma.chapter.update({ where: { id: CHAPTER.B }, data: { status: "ARCHIVED" } });
    expect((await send("POST /api/cron/cleanup-signups", {})).status).toBe(200);
    for (const c of ["A", "B"] as const) {
      const where = { chapterId: CHAPTER[c] };
      expect(await prisma.signup.count({ where })).toBe(2);
      expect(await prisma.emailLog.count({ where: { ...where, type: "CONFIRMATION" } })).toBe(0);
      expect(await prisma.actionStatistic.findMany({ where: { ...where, actionId: { not: null } }, select: { signupCount: true, districtId: true } }))
        .toEqual([{ signupCount: 1, districtId: rows(c).district }]);
    }
  });
});

it("a platform admin is an admin of a chapter they don't belong to", once, async () => {
  await reset();
  await prisma.membership.deleteMany({ where: { chapterId: CHAPTER.A, userId: PERSON.platformAdmin } });
  const { findMember } = await import("@/lib/members");
  expect(await findMember(CHAPTER.A, { id: PERSON.platformAdmin })).toMatchObject({ role: "ADMIN", active: true });
  logIn("platformAdmin");
  const { status, seen } = await send("GET /api/me/chapters", {});
  expect(status).toBe(200);
  expect(seen).toContain("A-DATA");
  expect(seen).toContain("B-DATA");
  expect((await send("GET /api/users", {})).seen).toContain(emailOf("platformAdmin"));
  expect((await send("GET /api/platform/chapters/[id]", { params: { id: CHAPTER.B } })).status).toBe(200);
});

describe("the page for all chapters", once, () => {
  beforeEach(async () => {
    await reset();
    logIn("platformAdmin");
    vi.stubEnv("OPERATOR_NAME", "Operator");
    vi.stubEnv("OPERATOR_ADDRESS", "Street 1");
  });

  const PATH = "/api/platform/chapters";
  const answerOf = <T = Record<string, unknown>>({ seen }: { seen: string }) => JSON.parse(seen.split("\n")[1]) as T;
  const of = (id: string, body?: unknown, userId = ""): Call => ({ params: { id, userId }, body });
  const contentOfA = async () => JSON.stringify(await Promise.all(TABLES.map((table) => prisma.$queryRawUnsafe(`SELECT t::text FROM "${table}" t WHERE "chapterId" = '${CHAPTER.A}' ORDER BY 1`))));
  const statusOf = async (id: string) => (await prisma.chapter.findUniqueOrThrow({ where: { id } })).status;

  async function createDraft(hostname = "c.example.org") {
    const answer = await send(`POST ${PATH}`, { body: { fullName: "Chapter C", shortName: "CC", hostname } });
    expect(answer.status, answer.seen).toBe(201);
    return answerOf<{ id: string }>(answer).id;
  }
  /** What the form of the page would send back unchanged */
  async function settingsOf(id: string) {
    type Answer = { settings: Record<string, unknown>; districts: object[]; addresses: { hostname: string }[] };
    const { settings, districts, addresses } = answerOf<Answer>(await send(`GET ${PATH}/[id]/settings`, of(id)));
    const [mainAddress = null, ...otherAddresses] = addresses.map(({ hostname }) => hostname);
    return { ...settings, districts, mainAddress, otherAddresses };
  }
  const save = async (id: string, changes: object) => send(`PUT ${PATH}/[id]/settings`, of(id, { ...(await settingsOf(id)), ...changes }));

  it("from the draft to a live chapter, step by step", async () => {
    const before = [await contentOfA(), await contentOfB()];
    const id = await createDraft();
    const { chapterOfHost } = await import("@/lib/chapter-settings");
    expect(await chapterOfHost("c.example.org")).toBeNull();

    const missing = async () => answerOf<{ missing: Record<string, unknown> }>(await send(`GET ${PATH}/[id]`, of(id))).missing;
    expect(await missing()).toMatchObject({ domain: false, districts: true, operator: false });
    const goLive = () => send(`PUT ${PATH}/[id]/status`, of(id, { status: "LIVE" }));
    expect(answerOf(await goLive())).toMatchObject({ code: "chapterIncomplete" });

    // Unfinished settings can be saved, wrong ones can't
    expect((await save(id, { contactEmail: "c@example.org" })).status).toBe(200);
    expect((await save(id, { imprintUrl: "javascript:alert(1)" })).status).toBe(400);
    expect((await missing()).settings).not.toContain("contactEmail");
    expect((await missing()).settings).toContain("imprintUrl");

    const complete = { ...(await settingsOf(CHAPTER.B)), shortName: "C", fullName: "Chapter C", senderName: "Sender C", contactEmail: "contact-c@example.org", mainAddress: "c.example.org" };
    // The map follows from the city, which has to be found first
    findCity.mockResolvedValueOnce(null);
    expect(answerOf(await save(id, complete))).toMatchObject({ issues: [{ field: "geocodingCity", rule: "placeNotFound" }] });
    const saved = await save(id, { ...complete, districts: [{ number: 1, name: "Centre" }] });
    expect(answerOf(saved)).toMatchObject({ place: "Found", districts: [{ number: 1, name: "Centre" }] });
    expect(Object.values(await missing()).flat().some(Boolean)).toBe(false);

    expect(answerOf(await goLive())).toMatchObject({ status: "LIVE" });
    expect(await chapterOfHost("c.example.org")).toMatchObject({ id, mapLatitude: 51, mapLongitude: 12, mapZoom: 12 });
    expect(mails).toEqual([]);
    // Setting it up changed nothing in the others
    expect([await contentOfA(), await contentOfB()]).toEqual(before);
  });

  it("shows nothing about volunteers and signups", async () => {
    for (const [route, id] of [[`GET ${PATH}`, ""], [`GET ${PATH}/[id]`, CHAPTER.B], [`GET ${PATH}/[id]/settings`, CHAPTER.B]]) {
      const { status, seen } = await send(route, of(id));
      expect(status).toBe(200);
      for (const hidden of ["Signup", "Vera", emailOf("volunteer"), emailOf("expert"), rows("B").email, accountOf("B").email]) expect(seen).not.toContain(hidden);
    }
  });

  it("other admins get nothing and change nothing", async () => {
    const before = await contentOfB();
    const settings = JSON.stringify(await prisma.chapter.findMany());
    for (const role of ["anonymous", "volunteer", "expert", "admin"] as const) {
      logIn(role);
      for (const key of Object.keys(HANDLERS).filter((name) => name.includes(PATH))) {
        const bodies = { status: "ARCHIVED", mainAddress: "x.example.org", otherAddresses: [], districts: [], firstName: "New", lastName: "", email: "x@example.org", fullName: "New", shortName: "New", hostname: "x.example.org" };
        const { status } = await send(key, { ...of(CHAPTER.B, key.startsWith("GET") ? undefined : bodies, PERSON.admin) });
        expect([401, 403], `${key} as ${role}`).toContain(status);
      }
    }
    expect(await contentOfB()).toBe(before);
    expect(JSON.stringify(await prisma.chapter.findMany())).toBe(settings);
  });

  it("archives only without upcoming actions, and never the chapter in use", async () => {
    const archive = (id: string) => send(`PUT ${PATH}/[id]/status`, of(id, { status: "ARCHIVED" }));
    expect(answerOf(await archive(CHAPTER.A))).toMatchObject({ code: "cannotArchiveOwnChapter" });
    expect(answerOf(await archive(CHAPTER.B))).toMatchObject({ code: "chapterHasActions" });
    // On the day itself, too: it has not taken place yet
    await prisma.action.update({ where: { id: rows("B").action }, data: { date: new Date("2027-03-10") } });
    expect(answerOf(await archive(CHAPTER.B))).toMatchObject({ code: "chapterHasActions" });
    await prisma.action.update({ where: { id: rows("B").action }, data: { date: new Date("2027-03-11"), status: "CANCELLED" } });
    expect((await archive(CHAPTER.B)).status).toBe(200);
    expect(await statusOf(CHAPTER.B)).toBe("ARCHIVED");

    const { chapterOfHost, liveChapters } = await import("@/lib/chapter-settings");
    expect(await chapterOfHost("b.example.org")).toMatchObject({ archived: true });
    expect((await liveChapters()).map(({ id }) => id)).toEqual([CHAPTER.A]);
    // The mail jobs and the menu leave it out
    await send("POST /api/cron/send-reminders", {});
    expect(mails.join()).not.toContain("B-DATA");
    expect((await send("GET /api/me/chapters", {})).seen).not.toContain("B-DATA");

    expect((await send(`PUT ${PATH}/[id]/status`, of(CHAPTER.B, { status: "LIVE" }))).status).toBe(200);
    expect(await chapterOfHost("b.example.org")).not.toHaveProperty("archived");
    expect(mails).toEqual([]);
  });

  it("addresses: the first one is the primary one, and one belongs to one chapter only", async () => {
    const saveAddresses = (mainAddress: string | null, ...otherAddresses: string[]) => save(CHAPTER.B, { mainAddress, otherAddresses });
    const { chapterOfHost } = await import("@/lib/chapter-settings");
    expect((await saveAddresses("New.example.org", "b.example.org")).status).toBe(200);
    expect(await chapterOfHost("b.example.org")).toMatchObject({ id: CHAPTER.B, hostname: "new.example.org" });

    const domains = () => prisma.chapterDomain.findMany({ orderBy: { hostname: "asc" }, select: { hostname: true, chapterId: true, isPrimary: true } });
    const before = await domains();
    expect(answerOf(await saveAddresses("a.example.org"))).toMatchObject({ code: "hostnameTaken" });
    // Only a draft can do without
    expect(answerOf(await saveAddresses(null))).toMatchObject({ issues: [{ field: "mainAddress", rule: "required" }] });
    for (const wrong of ["https://x.example.org", "x.example.org/path", "x y", ""]) expect((await saveAddresses(wrong)).status, wrong).toBe(400);
    expect((await saveAddresses("x.example.org", "X.example.org")).status).toBe(400);
    expect(await domains()).toEqual(before);
    expect(answerOf(await send(`POST ${PATH}`, { body: { fullName: "Chapter C", shortName: "CC", hostname: "a.example.org" } }))).toMatchObject({ code: "hostnameTaken" });
  });

  it("districts: the number says which one is meant, and those in use stay", async () => {
    const districts = (list: object[]) => save(CHAPTER.B, { districts: list });
    const stored = () => prisma.district.findUnique({ where: { id: rows("B").district }, select: { number: true, name: true } });
    expect((await districts([{ number: 1, name: "Renamed" }, { number: 2, name: "Second" }])).status).toBe(200);
    expect(await stored()).toEqual({ number: 1, name: "Renamed" });
    const refused = await save(CHAPTER.B, { districts: [{ number: 2, name: "Second" }], subtitle: "Not saved either" });
    expect(answerOf(refused)).toMatchObject({ code: "districtInUse" });
    expect(JSON.stringify(await settingsOf(CHAPTER.B))).not.toContain("Not saved either");
    // The name under a new number: still the same one, with its teams and actions
    expect((await districts([{ number: 7, name: "Renamed" }])).status).toBe(200);
    expect(await stored()).toEqual({ number: 7, name: "Renamed" });
    expect(await prisma.district.count({ where: { chapterId: CHAPTER.B } })).toBe(1);
    // Two that change places keep their numbers and swap the names
    await districts([{ number: 7, name: "Renamed" }, { number: 8, name: "Other" }]);
    await districts([{ number: 7, name: "Other" }, { number: 8, name: "Renamed" }]);
    expect(await stored()).toEqual({ number: 7, name: "Other" });
    expect(await prisma.district.findUnique({ where: { id: rows("A").district } })).toMatchObject({ number: 1, name: "District A-DATA" });
  });

  it("an ID that doesn't exist → 404", async () => {
    for (const id of ["abc", uuid("0", 999)]) {
      expect((await send(`GET ${PATH}/[id]`, of(id))).status).toBe(404);
      expect((await send(`GET ${PATH}/[id]/settings`, of(id))).status).toBe(404);
      expect((await send(`PUT ${PATH}/[id]/status`, of(id, { status: "LIVE" }))).status).toBe(404);
    }
  });

  it("the script deletes an archived chapter with its accounts, and nothing of the others", async () => {
    const { deleteChapter } = await import("@/lib/delete-chapter");
    // An open login link of an account ends with it, in every chapter
    await prisma.loginToken.deleteMany({ where: { chapterId: CHAPTER.A, email: accountOf("B").email } });
    const before = await contentOfA();
    expect(await deleteChapter(CHAPTER.B)).toMatchObject({ deleted: false });
    await prisma.chapter.updateMany({ data: { status: "ARCHIVED" } });
    expect(await deleteChapter(CHAPTER.A)).toMatchObject({ deleted: false });
    expect(await contentOfA()).toBe(before);

    // Only the account that belongs to no other chapter
    await prisma.membership.deleteMany({ where: { chapterId: CHAPTER.A, userId: PERSON.platformAdmin } });
    const contentWithoutThem = await contentOfA();
    // The platform admin belongs to no chapter then, and needs none
    expect(await deleteChapter(CHAPTER.B)).toEqual({ deleted: true, accounts: 1, members: 5 });
    expect(await contentOfA()).toBe(contentWithoutThem);
    expect(JSON.parse(await contentOfB())).toEqual(TABLES.map(() => []));
    expect(await prisma.chapter.count()).toBe(1);
    expect((await prisma.user.findMany({ select: { id: true } })).map(({ id }) => id).sort()).toEqual([...Object.values(PERSON), rows("A").user].sort());
  });
});

describe("chapterDb", once, () => {
  beforeEach(reset);

  it("stays in its chapter inside of a transaction, too", async () => {
    const { chapterDb, lockUntilCommit } = await import("@/lib/chapter-db");
    const db = chapterDb(CHAPTER.A);
    expect(db.chapterId).toBe(CHAPTER.A);
    await db.$transaction(async (tx) => {
      expect(tx.chapterId).toBe(CHAPTER.A);
      await lockUntilCommit(tx, "key");
      expect(await tx.team.findUnique({ where: { id: rows("B").team } })).toBeNull();
      expect((await tx.signup.deleteMany()).count).toBe(3);
    });
    expect(await prisma.signup.count({ where: { chapterId: CHAPTER.B } })).toBe(3);
    const [teams, actions] = await db.$transaction([db.team.count(), db.action.count()]);
    expect([teams, actions]).toEqual([2, 2]);
  });

  it("an ID that is no UUID matches nothing", async () => {
    expect(await prisma.action.findUnique({ where: { id: "abc" } })).toBeNull();
    expect(await prisma.action.count({ where: { teams: { some: { teamId: { in: ["abc", rows("A").team] } } } } })).toBe(2);
  });
});

it("tests every table with a chapter", once, async () => {
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT table_name AS name FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'chapterId'`;
  // Which address leads to which chapter: only platform admins change them
  const ofPlatform = ["chapter_domains"];
  expect(tables.map(({ name }) => name).sort()).toEqual([...TABLES, ...ofPlatform].sort());
});
