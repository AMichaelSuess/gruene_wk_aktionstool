/**
 * Two chapters on one server, each at its own address: Berlin-Mitte and the invented
 * Musterstadt from prisma/demo-chapter.ts, with another design and language.
 *
 * Every address is written in full here. Only the browser finds musterstadt.localhost,
 * so nothing goes there with page.request.
 */
import type { Page } from "@playwright/test";
import { BERLIN_MITTE_ENV } from "../src/__tests__/chapter-fixtures";
import { DEMO_ACCOUNTS, DEMO_ACTIONS, DEMO_CHAPTER_ID, DEMO_SETTINGS } from "../prisma/demo-chapter";
import { todayInBerlin } from "../src/lib/action-time";
import { FIRST_CHAPTER_ID } from "../src/lib/chapter-import";
import { CONSENT_VERSIONS, consentFields } from "../src/lib/consent";
import { E2E_BASE_URL, MUSTERSTADT_URL, e2eEnv } from "./env";
import { ACTIONS, EXPERT } from "./fixtures";
import { textOf } from "./helpers";
import { callCallback, loginLink, submitPassword, tokenOf } from "./login";
import { linkIn, MAILBOX_DOMAIN, mailsTo, nextMail, type Mail } from "./mailbox";
import { as } from "./people";
import { db, expect, test } from "./test";

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

const BERLIN = {
  id: FIRST_CHAPTER_ID,
  url: E2E_BASE_URL,
  action: ACTIONS.publicAction,
  sender: { from: `${BERLIN_MITTE_ENV.EMAIL_FROM_NAME} <${e2eEnv.EMAIL_FROM}>`, replyTo: BERLIN_MITTE_ENV.CONTACT_EMAIL },
};
const MUSTERSTADT = {
  id: DEMO_CHAPTER_ID,
  url: MUSTERSTADT_URL,
  action: DEMO_ACTIONS.infoStand,
  sender: { from: `${DEMO_SETTINGS.senderName} <${e2eEnv.EMAIL_FROM}>`, replyTo: DEMO_SETTINGS.contactEmail },
};
type Chapter = typeof BERLIN | typeof MUSTERSTADT;

/** Sent in the name of the chapter, answers go to it, and every link to the app leads to its address */
function expectSentBy({ url, sender }: Chapter, mail: Mail) {
  expect({ from: mail.from.replaceAll('"', ""), replyTo: mail.replyTo }, mail.subject).toEqual(sender);
  const links = mail.links.filter((link) => link.includes("localhost"));
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) expect(new URL(link).origin, link).toBe(url);
}

const WORDS = {
  de: { first: "Vorname", last: "Nachname", email: "E-Mail", phone: /^Telefonnummer/, submit: "Jetzt anmelden", done: "Anmeldung erfolgreich!" },
  en: { first: "First name", last: "Last name", email: "Email", phone: /^Phone number/, submit: "Sign up now", done: "You are signed up!" },
};

async function signUp(page: Page, { url, action }: Chapter, locale: "de" | "en", email: string) {
  const words = WORDS[locale];
  await page.goto(`${url}/signup?actions=${action.id}`);
  await expect(page).toHaveURL(`${url}/${locale}/signup?actions=${action.id}`);
  await page.getByLabel(words.first).fill("Bea");
  await page.getByLabel(words.last).fill("Beide");
  await page.getByLabel(words.email).fill(email);
  await page.getByRole("textbox", { name: words.phone }).fill("0170 8888888");
  await page.locator('label[for="privacy-consent"]').first().click();
  await page.getByRole("button", { name: words.submit }).click();
  await expect(page.getByText(words.done)).toBeVisible();
}

// The app speaks no French, so the default language of each chapter counts
test.use({ locale: "fr-FR", extraHTTPHeaders: { "x-forwarded-for": "10.30.0.1" } });

test.describe("each address shows its own chapter", () => {
  test("design, language, name and actions", async ({ page }) => {
    for (const [here, there, locale, theme, name, foreign] of [
      [BERLIN, MUSTERSTADT, "de", "brutalist", "Berlin-Mitte", /Musterst/],
      [MUSTERSTADT, BERLIN, "en", "emerald", "Musterstadt", /Berlin|Wahlkreis|electoral district/i],
    ] as const) {
      await page.goto(here.url);
      await expect(page).toHaveURL(`${here.url}/${locale}`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("banner")).toContainText(name);
      await expect(page.getByText(here.action.title)).toBeVisible();
      await expect(page.getByText(there.action.title)).toHaveCount(0);
      expect(await textOf(page)).not.toMatch(foreign);
    }
  });

  test("the privacy policy names who runs the platform, if that is somebody else", async ({ page }) => {
    await page.goto(`${MUSTERSTADT.url}/de/privacy`);
    await expect(page.getByText(DEMO_SETTINGS.legalName).first()).toBeVisible();
    const policy = await textOf(page);
    expect(policy).toContain("Betrieb der Plattform");
    expect(policy).toContain(e2eEnv.OPERATOR_NAME);
    expect(policy).toContain(e2eEnv.EMAIL_PROVIDER);

    // The first chapter runs the platform itself
    await page.goto(`${BERLIN.url}/de/privacy`);
    expect(await textOf(page)).not.toContain("Betrieb der Plattform");
  });

  test.describe(() => {
    test.use({ allowedErrors: [/status of 404/] });

    test("an action doesn't exist at the address of the other chapter", async ({ page }) => {
      for (const [here, there] of [[BERLIN, MUSTERSTADT], [MUSTERSTADT, BERLIN]]) {
        const status = async (id: string) => (await page.goto(`${here.url}/api/actions/${id}`))?.status();
        expect(await status(here.action.id)).toBe(200);
        expect(await status(there.action.id)).toBe(404);
      }
    });
  });
});

test.describe("one person in both chapters", () => {
  const email = `both${MAILBOX_DOMAIN}`;

  test("signs up in both, uses one account in both and switches between them", async ({ page }) => {
    await signUp(page, BERLIN, "de", email);
    const german = await nextMail(email, 1);
    expect(german.subject).toMatch(/^Deine Anmeldung bei .*Berlin-Mitte/);
    expectSentBy(BERLIN, german);

    await signUp(page, MUSTERSTADT, "en", email);
    const english = await nextMail(email, 2);
    expect(english.subject).toMatch(/^Your signup with .*Musterstadt/);
    expectSentBy(MUSTERSTADT, english);
    expect(english.text).toContain(MUSTERSTADT.action.title);
    expect(english.text).not.toContain(BERLIN.action.title);

    // An account in the first chapter, from the link in its email
    await page.goto(linkIn(german, "/login/create-account"));
    await page.getByLabel(/^Ja, ich bin einverstanden/).check();
    await page.getByRole("button", { name: "Konto anlegen" }).click();
    await expect(page).toHaveURL(`${BERLIN.url}/de/manage/my-signups`);
    await expect(page.getByText(BERLIN.action.title)).toBeVisible();
    await expect(page.getByText(MUSTERSTADT.action.title)).toHaveCount(0);
    // Only for people with several chapters
    await expect(page.getByRole("link", { name: "Meine Kreisverbände" })).toHaveCount(0);

    // It isn't logged in at the other one, and doesn't belong to it yet
    await page.goto(`${MUSTERSTADT.url}/manage/my-signups`);
    await expect(page).toHaveURL(`${MUSTERSTADT.url}/en/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    const login = await nextMail(email, 3);
    expectSentBy(MUSTERSTADT, login);
    await page.goto(linkIn(login, "/login/confirm"));
    await expect(page.getByRole("heading", { name: "Use your account here, too" })).toBeVisible();
    expect(await db.membership.count({ where: { user: { email } } })).toBe(1);
    await page.getByLabel(/^Yes, I agree/).check();
    await page.getByRole("button", { name: "Use my account here, too" }).click();
    await expect(page).toHaveURL(`${MUSTERSTADT.url}/en/manage/my-signups`);
    await expect(page.getByText(MUSTERSTADT.action.title)).toBeVisible();
    await expect(page.getByText(BERLIN.action.title)).toHaveCount(0);
    expect(await db.user.count({ where: { email } })).toBe(1);

    // Both logins last, so switching leads straight to the other one
    await page.getByRole("link", { name: "My local chapters" }).click();
    await page.getByRole("link", { name: /^Switch: .*Berlin-Mitte/ }).click();
    await expect(page).toHaveURL(new RegExp(`^${BERLIN.url}/de/manage/`));
    await expect(page.getByRole("link", { name: "Meine Kreisverbände" })).toBeVisible();
  });

  test("the link in an email withdraws only the signup of that chapter", async ({ page }) => {
    const other = `withdraw${MAILBOX_DOMAIN}`;
    await signUp(page, BERLIN, "de", other);
    await signUp(page, MUSTERSTADT, "en", other);
    await page.goto(linkIn(await nextMail(other, 2), "/unsubscribe"));
    await page.getByRole("button", { name: "Cancel my signup now" }).click();
    await expect(page.getByText("Your signup is cancelled")).toBeVisible();
    expect(await db.signup.findMany({ where: { email: other }, select: { chapterId: true } })).toEqual([{ chapterId: BERLIN.id }]);
  });
});

test.describe("staff of one chapter", () => {
  const { admin } = DEMO_ACCOUNTS;

  test("sees only its own data", async ({ page }) => {
    await page.goto(MUSTERSTADT.url + (await loginLink(admin.email, undefined, DEMO_CHAPTER_ID)));
    await page.getByLabel("Password", { exact: true }).fill(admin.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(`${MUSTERSTADT.url}/en/manage/actions`);
    await expect(page.getByText(MUSTERSTADT.action.title)).toBeVisible();
    await expect(page.getByText(BERLIN.action.title)).toHaveCount(0);

    await page.goto(`${MUSTERSTADT.url}/en/manage/users`);
    await expect(page.getByText(admin.email).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(EXPERT.email)).toHaveCount(0);
  });

  test("has no access to the other one, not even with a link from there and the password", async ({ page, request }) => {
    const token = tokenOf(await loginLink(admin.email));
    expect(await callCallback(request, { token, password: admin.password })).toBe(false);
    // The same check lets a person of this chapter in
    await page.goto(BERLIN.url + (await loginLink(EXPERT.email)));
    await submitPassword(page, EXPERT.password);
    await expect(page).toHaveURL(`${BERLIN.url}/de/manage/actions`);
  });
});

test.describe("cron jobs", () => {
  // One email per run: between two, a job waits up to 45 seconds
  const run = async (page: Page, job: string) => {
    const res = await page.request.post(`${E2E_BASE_URL}/api/cron/${job}`, { headers: { Authorization: `Bearer ${e2eEnv.CRON_SECRET}` } });
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()) as Record<string, unknown>;
  };

  /** An action of the chapter with one signup, some days from today */
  async function createAction({ id: chapterId }: Chapter, name: string, days: number) {
    const { id: createdById } = await db.user.findFirstOrThrow({ where: { memberships: { some: { chapterId, role: "EXPERT" } } } });
    const date = new Date(new Date(`${todayInBerlin()}T00:00:00Z`).getTime() + days * DAY);
    const contact = `contact-${name}${MAILBOX_DOMAIN}`;
    const volunteer = `volunteer-${name}${MAILBOX_DOMAIN}`;
    const { id } = await db.action.create({
      data: {
        chapterId,
        title: `E2E cron ${name}`,
        date,
        startTime: "10:00",
        endTime: "12:00",
        address: "Marktplatz 1",
        contactName: "Kim Kontakt",
        contactEmail: contact,
        contactPhone: "030 1",
        createdById,
        signups: { create: { firstName: "Cora", lastName: "Cron", email: volunteer, phone: "0170 1" } },
      },
    });
    return { id, contact, volunteer };
  }

  test.beforeAll(async () => {
    // What the other specs did today would send more emails
    await db.signup.updateMany({ data: { createdAt: ago(3) } });
    await db.emailLog.updateMany({ data: { sentAt: ago(3) } });
  });

  test("the reminder and the daily summary come from the chapter of the action", async ({ page }) => {
    const created: Awaited<ReturnType<typeof createAction>>[] = [];
    for (const [chapter, name, language] of [[BERLIN, "berlin", "Hallo"], [MUSTERSTADT, "musterstadt", "Hello"]] as const) {
      const own = await createAction(chapter, name, 1);
      created.push(own);
      // Nobody gets a second one, so in the second round only the new people get any
      expect(await run(page, "send-reminders")).toMatchObject({ emailsSent: 1, signups: created.length, failedChapters: [] });
      expect(await run(page, "daily-summary")).toMatchObject({ signups: created.length, failedChapters: [] });
      for (const address of [own.volunteer, own.contact]) {
        const mail = await nextMail(address);
        expectSentBy(chapter, mail);
        expect(mail.text).toContain(language);
        expect(mail.text).toContain(`E2E cron ${name}`);
        expect(mail.text).not.toContain(`E2E cron ${name === "berlin" ? "musterstadt" : "berlin"}`);
      }
    }

    for (const { volunteer, contact } of created) expect([mailsTo(volunteer).length, mailsTo(contact).length]).toEqual([1, 1]);
    await db.action.deleteMany({ where: { id: { in: created.map(({ id }) => id) } } });
  });

  test("signups are deleted 72 hours after the action, in every chapter", async ({ page }) => {
    const old = [await createAction(BERLIN, "old-berlin", -5), await createAction(MUSTERSTADT, "old-musterstadt", -5)];
    expect(await run(page, "cleanup-signups")).toMatchObject({ processed: 2, deleted: 2, errors: [], failedChapters: [] });
    const where = { actionId: { in: old.map(({ id }) => id) } };
    expect(await db.signup.count({ where })).toBe(0);
    const statistics = await db.actionStatistic.findMany({ where, select: { chapterId: true, signupCount: true } });
    expect(statistics).toHaveLength(2);
    expect(statistics).toEqual(expect.arrayContaining([{ chapterId: BERLIN.id, signupCount: 1 }, { chapterId: MUSTERSTADT.id, signupCount: 1 }]));
    await db.action.deleteMany({ where: { id: { in: old.map(({ id }) => id) } } });
  });

  test("an unused account gets its notice from its chapter, and is deleted in every chapter", async ({ page }) => {
    const consent = consentFields(CONSENT_VERSIONS.de);
    const unused = `unused${MAILBOX_DOMAIN}`;
    const gone = `gone${MAILBOX_DOMAIN}`;
    await db.user.create({ data: { email: unused, firstName: "Ulla", ...consent, lastActiveAt: ago(400), ...as("VOLUNTEER", { chapterId: MUSTERSTADT.id }) } });
    await db.user.create({
      data: {
        email: gone,
        firstName: "Gero",
        ...consent,
        lastActiveAt: ago(400),
        deletionNoticeSentAt: ago(31),
        deletionReminderSentAt: ago(8),
        memberships: { create: [{ chapterId: BERLIN.id, role: "VOLUNTEER" }, { chapterId: MUSTERSTADT.id, role: "VOLUNTEER" }] },
      },
    });
    expect(await run(page, "cleanup-accounts")).toEqual({ notices: 1, reminders: 0, deleted: 1, failed: 0 });
    expect(await db.user.count({ where: { email: gone } })).toBe(0);

    const mail = await nextMail(unused);
    expectSentBy(MUSTERSTADT, mail);
    await page.goto(linkIn(mail, "/login/keep-account"));
    await page.getByRole("button", { name: "Keep my account" }).click();
    await expect(page.getByRole("heading", { name: "Your account stays" })).toBeVisible();
    expect((await db.user.findUniqueOrThrow({ where: { email: unused } })).deletionNoticeSentAt).toBeNull();
  });
});
