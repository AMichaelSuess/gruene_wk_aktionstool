/**
 * Volunteer accounts: create one with a link, log in without a password, delete
 * it; see, change and withdraw signups; the filled-in signup form; an admin
 * gives and takes away the expert role; everyone agrees once to having an
 * account. Runs against the real NextAuth callback and database.
 *
 * The login limits are per IP: this file uses its own one, so its refused
 * logins don't add up with those of login.spec.ts.
 */
import { createHmac } from "crypto";
import bcrypt from "bcryptjs";
import type { Browser, Locator, Page } from "@playwright/test";
import type { Prisma, Role } from "@prisma/client";
import { FIRST_CHAPTER_ID } from "../src/lib/chapter-import";
import { CONSENT_VERSIONS, consentFields } from "../src/lib/consent";
import { e2eEnv } from "./env";
import { ACTIONS, EXPERT, TEAM_MITTE_ID, VOLUNTEER } from "./fixtures";
import { atEveryWidth } from "./helpers";
import { accountLink, callCallback, login, loginAsVolunteer, loginLink, passwordLink, submitPassword, tokenOf } from "./login";
import { as, findPerson } from "./people";
import { db, expect, test } from "./test";

const headersFor = (ip: string) => ({ "x-forwarded-for": ip });
test.use({ extraHTTPHeaders: headersFor("10.20.0.1") });

const DOMAIN = "@volunteer.e2e.test";
const PASSWORD = "e2e-volunteer-password";
const LINK_USED_UP = "Dieser Link funktioniert nicht mehr";
const NOT_FOUND = /status of 404/;
const REMEMBER = /^Angaben für die nächste Anmeldung merken/;
const CONSENT = /^Ja, ich bin einverstanden/;

/** A fresh account, by default a volunteer who has agreed */
async function createAccount(
  name: string,
  { role = "VOLUNTEER", active, teamIds, ...data }: Partial<Prisma.UserUncheckedCreateInput> & { role?: Role; active?: boolean; teamIds?: string[] } = {}
) {
  const email = `${name}${DOMAIN}`;
  await db.user.deleteMany({ where: { email } });
  await db.user.create({ data: { email, firstName: "Person", lastName: name, ...as(role, { active, teamIds }), ...consentFields(CONSENT_VERSIONS.de), ...data } });
  return { email, password: PASSWORD };
}
const staff = async (role: "EXPERT" | "ADMIN" = "EXPERT") => ({ role, password: await bcrypt.hash(PASSWORD, 4) });
const stored = (email: string) => findPerson(db, { email });
/** Someone else changes the role in the chapter */
const setRole = async (email: string, role: Role) => void (await db.membership.updateMany({ where: { user: { email } }, data: { role } }));

// Leave the data as the other specs expect it
test.afterAll(async () => {
  await db.signup.deleteMany({ where: { OR: [{ email: { endsWith: DOMAIN } }, { email: VOLUNTEER.email }] } });
  await db.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await db.loginToken.deleteMany();
  await db.accountToken.deleteMany();
});

/**
 * Whether the session still works. Asks for the check against the database that
 * a session otherwise gets every 5 minutes.
 */
async function sessionAlive(page: Page): Promise<boolean> {
  const { csrfToken } = (await (await page.request.get("/api/auth/csrf")).json()) as { csrfToken: string };
  await page.request.post("/api/auth/session", { data: { csrfToken, data: {} } });
  return (await page.request.get("/api/me")).ok();
}

async function asAdmin(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL, storageState: "e2e/.auth/admin.json" });
  return { page: await context.newPage(), close: () => context.close() };
}

test.describe("Volunteer: new account", () => {
  test.use({ allowedErrors: [NOT_FOUND] });

  test("an unknown address gets a link; only „Konto anlegen“ creates the account and logs in", async ({ page }) => {
    const email = `new${DOMAIN}`;
    await page.goto("/login");
    await page.getByLabel("E-Mail").fill(email);
    await page.getByRole("button", { name: "Weiter" }).click();
    await expect(page.getByRole("heading", { name: "Schau in dein Postfach" })).toBeVisible();
    await expect.poll(() => db.emailLog.count({ where: { type: "LOGIN_LINK", recipientEmail: email } })).toBe(1);

    // Opening the link changes nothing, also not several times
    const link = await loginLink(email);
    for (let i = 0; i < 3; i++) {
      await page.goto("about:blank");
      await page.goto(link);
      await expect(page.getByText("Für diese Adresse gibt es noch kein Konto")).toBeVisible();
    }
    expect(await db.user.count({ where: { email } })).toBe(0);

    await page.getByLabel("Vorname").fill("Nina");
    await page.getByLabel("Nachname").fill("von der Neu");
    await expect(page.getByLabel(CONSENT)).not.toBeChecked();
    // The page asks for the box, in German
    const missing = page.getByText("Bitte setze das Häkchen: Ohne deine Einwilligung geht es nicht");
    await page.getByRole("button", { name: "Konto anlegen" }).click();
    await expect(page.getByLabel(CONSENT)).toBeFocused();
    await expect(missing).toBeVisible();
    expect(await db.user.count({ where: { email } })).toBe(0);

    await page.getByLabel(CONSENT).check();
    await expect(missing).toHaveCount(0);
    await page.getByRole("button", { name: "Konto anlegen" }).click();
    await expect(page).toHaveURL("/de/manage/my-signups");
    await expect(page.getByText("Angemeldet als Freiwillige*r")).toBeVisible();
    expect(await stored(email)).toMatchObject({
      firstName: "Nina",
      lastName: "von der Neu",
      role: "VOLUNTEER",
      password: null,
      consentVersion: CONSENT_VERSIONS.de,
      lastActiveAt: expect.any(Date) as Date,
    });

    const cookies = await page.context().cookies();
    expect(JSON.stringify(cookies)).not.toContain(tokenOf(link));
    expect(cookies.map((c) => c.name)).not.toContain("trusted-browser");

    // The link worked once
    await page.goto("about:blank");
    await page.goto(link);
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
  });

  test("parallel requests create one account", async ({ request }) => {
    const email = `parallel${DOMAIN}`;
    const data = { token: tokenOf(await loginLink(email)), firstName: "Paul", lastName: "Parallel", consent: CONSENT_VERSIONS.de };
    const results = await Promise.all(Array.from({ length: 6 }, () => request.post("/api/accounts", { data })));
    expect(results.map((r) => r.status()).sort()).toEqual([201, 404, 404, 404, 404, 404]);
    expect(await db.user.count({ where: { email } })).toBe(1);
  });

  test("an inactive account can't be replaced by a new one", async ({ page, request }) => {
    const { email } = await createAccount("inactive", { active: false });
    const link = await loginLink(email);
    await page.goto(link);
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
    const data = { token: tokenOf(link), firstName: "Ina", lastName: "Inaktiv", consent: CONSENT_VERSIONS.de };
    expect((await request.post("/api/accounts", { data })).status()).toBe(404);
    expect(await callCallback(request, { token: tokenOf(link), consent: CONSENT_VERSIONS.de })).toBe(false);
    expect(await stored(email)).toMatchObject({ active: false, firstName: "Person", lastName: "inactive" });
  });

  test("the address got an account while the page was open → the page offers the login", async ({ page }) => {
    const email = `meanwhile${DOMAIN}`;
    await page.goto(await loginLink(email));
    await page.getByLabel("Vorname").fill("Mia");
    await page.getByLabel("Nachname").fill("Mittendrin");
    await page.getByLabel(CONSENT).check();
    await createAccount("meanwhile");
    await page.getByRole("button", { name: "Konto anlegen" }).click();
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();
    await expect(page).toHaveURL("/de/manage/my-signups");
  });
});

test.describe("Volunteer: account from the confirmation of a signup", () => {
  test.use({ allowedErrors: [NOT_FOUND] });

  test("sign up, open the link, agree: logged in, with the details of the signup", async ({ page }) => {
    const email = `from-signup${DOMAIN}`;
    await page.goto(`/signup?actions=${ACTIONS.editAction.id}`);
    await page.getByLabel("Vorname").fill("Sina Marie");
    await page.getByLabel("Nachname").fill("Signup");
    await page.getByLabel("E-Mail").fill(email);
    await page.getByRole("textbox", { name: /^Telefonnummer/ }).fill("0170 4545454");
    await page.getByRole("textbox", { name: /^Signal-Nutzername/ }).fill("sina.42");
    await page.locator("label[for=privacy-consent]").first().click();
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();
    await expect(page.getByText("Möchtest du deine Anmeldungen später ansehen oder ändern?")).toBeVisible();
    // The signup itself creates a link, but no account
    await expect.poll(() => db.accountToken.count({ where: { email } })).toBe(1);
    expect(await db.user.count({ where: { email } })).toBe(0);

    const link = await accountLink(email);
    await page.goto(link);
    await expect(page.getByLabel("Vorname")).toHaveValue("Sina Marie");
    await expect(page.getByRole("textbox", { name: /^Telefonnummer/ })).toHaveValue("0170 4545454");
    await expect(page.getByRole("textbox", { name: /^Signal-Nutzername/ })).toHaveValue("sina.42");
    await expect(page.getByLabel(CONSENT)).not.toBeChecked();
    expect(await db.user.count({ where: { email } })).toBe(0);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 700 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
    }

    await page.getByRole("textbox", { name: /^Telefonnummer/ }).fill("0170 5656565");
    await page.getByLabel(CONSENT).check();
    await page.getByRole("button", { name: "Konto anlegen" }).click();
    await expect(page).toHaveURL("/de/manage/my-signups");
    await expect(page.getByRole("heading", { name: ACTIONS.editAction.title })).toBeVisible();
    expect(await stored(email)).toMatchObject({
      firstName: "Sina Marie",
      phone: "0170 5656565",
      signalName: "sina.42",
      role: "VOLUNTEER",
      consentVersion: CONSENT_VERSIONS.de,
    });
    expect(await db.accountToken.count({ where: { email } })).toBe(0);
    expect(JSON.stringify(await page.context().cookies())).not.toContain(tokenOf(link));

    // Used up: leads to the login with the address filled in
    await page.goto("about:blank");
    await page.goto(link);
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
    await page.getByRole("link", { name: "Weiter" }).click();
    await expect(page.getByLabel("E-Mail")).toHaveValue(email);
  });

  test("the link never logs in to an existing account", async ({ page, playwright, baseURL }) => {
    for (const [name, data] of [["has-account", {}], ["has-staff-account", await staff("ADMIN")]] as const) {
      const { email } = await createAccount(name, data);
      const token = tokenOf(await accountLink(email));
      const before = await stored(email);
      const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: headersFor("10.20.0.3") });
      expect(await callCallback(request, { token, password: PASSWORD, consent: CONSENT_VERSIONS.de })).toBe(false);
      const body = { token, firstName: "Eva", lastName: "Evil", consent: CONSENT_VERSIONS.de };
      expect((await request.post("/api/accounts", { data: body })).status()).toBe(404);
      expect((await request.post("/api/accounts/lookup", { data: { token } })).status()).toBe(404);
      await request.dispose();
      expect(await stored(email)).toEqual(before);
    }
    await page.goto("/login/create-account#token=x");
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
  });
});

test.describe("Volunteer: login", () => {
  test("the link and a click, without a password", async ({ page }) => {
    const { email } = await createAccount("login");
    await page.goto(await loginLink(email));
    await expect(page.getByLabel("Passwort", { exact: true })).toHaveCount(0);
    await expect(page.getByText("30 Tage")).toHaveCount(0);
    // Agreed before, so not asked again
    await expect(page.getByLabel(CONSENT)).toHaveCount(0);
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();
    await expect(page).toHaveURL("/de/manage/my-signups");

    await page.goto("/");
    await expect(page.getByRole("link", { name: "Meine Anmeldungen" })).toHaveAttribute("href", "/de/manage/my-signups");
    await expect(page.getByRole("link", { name: "Zum internen Bereich" })).toHaveCount(0);
  });

  test("the server decides by the role in the database, whatever is sent", async ({ playwright, baseURL }) => {
    const attempt = async (fields: Record<string, string>) => {
      const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: headersFor("10.20.0.2") });
      const loggedIn = await callCallback(request, fields);
      const cookies = (await request.storageState()).cookies.map((c) => c.name);
      await request.dispose();
      expect(cookies).not.toContain("trusted-browser");
      return loggedIn;
    };

    const volunteer = await createAccount("direct");
    const token = tokenOf(await loginLink(volunteer.email));
    expect(await attempt({ email: volunteer.email, password: PASSWORD }), "no link").toBe(false);
    expect(await attempt({ token, trustBrowser: "true" }), "volunteer, link alone").toBe(true);
    expect(await attempt({ token }), "link used before").toBe(false);

    // The link was sent to a volunteer; then an admin made them staff
    for (const role of ["EXPERT", "ADMIN"] as const) {
      const link = tokenOf(await loginLink(volunteer.email));
      await setRole(volunteer.email, role);
      expect(await attempt({ token: link }), `${role}, link alone`).toBe(false);
      expect(await attempt({ token: link, password: PASSWORD }), `${role} without a password`).toBe(false);
      await db.user.update({ where: { email: volunteer.email }, data: { password: (await staff()).password } });
      expect(await attempt({ token: link }), `${role} with a password, link alone`).toBe(false);
      expect(await attempt({ token: link, password: PASSWORD }), `${role}, link and password`).toBe(true);
      await db.user.update({ where: { email: volunteer.email }, data: { password: null } });
      await setRole(volunteer.email, "VOLUNTEER");
    }
  });

  test("sees no internal page and no staff data", async ({ page }) => {
    await loginAsVolunteer(page, (await createAccount("closed")).email);
    await expect(page).toHaveURL("/de/manage/my-signups");
    await page.getByRole("link", { name: "Mein Konto" }).click();
    await expect(page.getByRole("heading", { name: "Konto löschen" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Passwort ändern" })).toHaveCount(0);
    for (const label of ["Aktionen", "Statistik", "Benutzer*innen", "Teams"]) {
      await expect(page.getByRole("navigation").getByRole("link", { name: label, exact: true })).toHaveCount(0);
    }

    for (const path of ["/manage", "/manage/actions", "/manage/statistics", "/manage/users", "/manage/teams"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL("/de/manage/my-signups");
    }
    for (const path of ["/api/signups/export", "/api/actions/export", "/api/users", "/api/statistics", "/api/teams"]) {
      const status = (await page.request.get(path)).status();
      expect([401, 403], path).toContain(status);
    }
    const change = { currentPassword: PASSWORD, newPassword: "another-password-1" };
    expect((await page.request.put("/api/me/password", { data: change })).status()).toBe(400);
  });
});

test.describe("Consent of people who were never asked", () => {
  test("an expert agrees once at the next login; without it the server refuses", async ({ page, request }) => {
    const account = await createAccount("not-asked", { ...(await staff()), consentAt: null, consentVersion: null });
    const token = tokenOf(await loginLink(account.email));
    expect(await callCallback(request, { token, password: PASSWORD })).toBe(false);

    await page.goto(await loginLink(account.email));
    await submitPassword(page, PASSWORD);
    await expect(page.getByLabel(CONSENT)).toBeFocused();
    await page.getByLabel(CONSENT).check();
    await submitPassword(page, PASSWORD);
    await expect(page).toHaveURL("/de/manage/actions");
    expect(await stored(account.email)).toMatchObject({ consentVersion: CONSENT_VERSIONS.de });

    await page.context().clearCookies();
    await login(page, account);
    await expect(page).toHaveURL("/de/manage/actions");
  });

  test("an invited person agrees when choosing the password", async ({ page }) => {
    const { email } = await createAccount("invited", {
      ...(await staff()),
      mustChangePassword: true,
      consentAt: null,
      consentVersion: null,
    });
    await page.goto(await passwordLink(email));
    await page.getByLabel(/^Neues Passwort(?! wiederholen)/).fill(PASSWORD);
    await page.getByLabel("Neues Passwort wiederholen").fill(PASSWORD);
    await page.getByLabel(CONSENT).check();
    await page.getByRole("button", { name: "Speichern und anmelden" }).click();
    await expect(page).toHaveURL("/de/manage/actions");
    expect(await stored(email)).toMatchObject({ consentVersion: CONSENT_VERSIONS.de });
  });
});

test.describe("Volunteer: change of role", () => {
  test("promotion ends the session and requires a password", async ({ page, browser, baseURL }) => {
    const { email } = await createAccount("promoted");
    await loginAsVolunteer(page, email);
    await expect(page).toHaveURL("/de/manage/my-signups");
    expect(await sessionAlive(page)).toBe(true);
    const openLink = await loginLink(email);

    const admin = await asAdmin(browser, baseURL);
    await admin.page.goto("/manage/users");
    await expect(admin.page.getByRole("cell", { name: EXPERT.email })).toBeVisible();
    await admin.page.getByLabel("Rolle").selectOption("Freiwillige*r");
    await expect(admin.page.getByRole("cell", { name: EXPERT.email })).toHaveCount(0);
    await expect(admin.page.getByRole("cell", { name: email })).toBeVisible();
    await admin.page.getByRole("row", { name: email }).getByRole("link", { name: "Bearbeiten" }).click();
    // The list has a field "Rolle", too
    await expect(admin.page.getByRole("heading", { name: "Benutzer*in bearbeiten" })).toBeVisible();
    await admin.page.getByLabel("Rolle").selectOption("EXPERT");
    await expect(admin.page.getByText("Sie bekommt eine E-Mail mit einem Link und wählt damit ein Passwort")).toBeVisible();
    await admin.page.getByRole("button", { name: "Speichern" }).click();
    // The E2E mail server drops every mail
    await expect(admin.page.getByText("Person promoted ist jetzt Expert*in, aber der Link")).toBeVisible();
    await admin.close();

    expect(await db.emailLog.count({ where: { type: "PASSWORD_LINK", recipientEmail: email } })).toBe(1);
    expect(await stored(email)).toMatchObject({ role: "EXPERT", password: null, mustChangePassword: true });
    expect(await sessionAlive(page)).toBe(false);

    // A link sent before no longer logs in on its own
    await page.context().clearCookies();
    await page.goto(openLink);
    await expect(page.getByLabel("Passwort", { exact: true })).toBeVisible();
    expect(await callCallback(page.request, { token: tokenOf(openLink) })).toBe(false);

    await page.goto(await passwordLink(email));
    await page.getByLabel(/^Neues Passwort(?! wiederholen)/).fill(PASSWORD);
    await page.getByLabel("Neues Passwort wiederholen").fill(PASSWORD);
    await page.getByRole("button", { name: "Speichern und anmelden" }).click();
    await expect(page).toHaveURL("/de/manage/actions");
  });

  test("demotion removes password, teams and the trusted browser", async ({ page, browser, baseURL }) => {
    const account = await createAccount("demoted", { ...(await staff()), teamIds: [TEAM_MITTE_ID] });
    await page.goto(await loginLink(account.email));
    await page.getByLabel(/30 Tage lang/).check();
    await submitPassword(page, account.password);
    await expect(page).toHaveURL("/de/manage/actions");

    const admin = await asAdmin(browser, baseURL);
    await admin.page.goto(`/manage/users/${(await stored(account.email)).id}`);
    await admin.page.getByLabel("Rolle").selectOption("VOLUNTEER");
    await expect(admin.page.getByText("Ihr Passwort und ihre Teams werden gelöscht")).toBeVisible();
    await admin.page.getByRole("button", { name: "Speichern" }).click();
    await expect(admin.page).toHaveURL("/de/manage/users");
    await admin.close();

    expect(await stored(account.email)).toMatchObject({ role: "VOLUNTEER", password: null, teams: [] });
    expect(await sessionAlive(page)).toBe(false);
    await page.context().clearCookies({ name: "authjs.session-token" });
    expect(await callCallback(page.request, account)).toBe(false);

    await loginAsVolunteer(page, account.email);
    await expect(page).toHaveURL("/de/manage/my-signups");
  });
});

test.describe("Volunteer: delete the own account", () => {
  test("the account is gone, open signups stay", async ({ page }) => {
    const { email } = await createAccount("leaving");
    await db.signup.create({
      data: { chapterId: FIRST_CHAPTER_ID, actionId: ACTIONS.editAction.id, email, firstName: "Lea", lastName: "Leaving", phone: "0170 5555555" },
    });
    await loginAsVolunteer(page, email);
    await page.getByRole("link", { name: "Mein Konto" }).click();
    await page.getByRole("button", { name: "Konto löschen" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Deine Anmeldungen für Aktionen bleiben bestehen.")).toBeVisible();
    await dialog.getByRole("button", { name: "Abbrechen" }).click();
    expect(await db.user.count({ where: { email } })).toBe(1);

    await page.getByRole("button", { name: "Konto löschen" }).click();
    await dialog.getByRole("button", { name: "Endgültig löschen" }).click();
    await expect(page).toHaveURL("/de/login?accountDeleted=1");
    await expect(page.getByText("Dein Konto wurde gelöscht.")).toBeVisible();
    expect(await db.user.count({ where: { email } })).toBe(0);
    expect(await db.signup.count({ where: { email } })).toBe(1);

    await page.goto("/manage/account");
    await expect(page).toHaveURL(/\/login/);
  });

  test("experts and admins can't delete their own account", async ({ page }) => {
    const account = await createAccount("staff-stays", await staff());
    await login(page, account);
    await expect(page).toHaveURL("/de/manage/actions");
    await page.goto("/manage/account");
    await expect(page.getByRole("heading", { name: "Passwort ändern" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Konto löschen" })).toHaveCount(0);
    expect((await page.request.delete("/api/me")).status()).toBe(403);
    expect(await db.user.count({ where: { email: account.email } })).toBe(1);
  });
});

/** Signs the person up for actions directly in the database */
const signUp = (email: string, ...actionIds: string[]) =>
  db.signup.createMany({
    data: actionIds.map((actionId) => ({ chapterId: FIRST_CHAPTER_ID, actionId, email, firstName: "Sam", lastName: "Signup", phone: "0170 1212121" })),
  });
const cardOf = (page: Page, title: string) =>
  page.locator("main div").filter({ has: page.getByRole("heading", { name: title, level: 3 }) }).last().locator("..");

test.describe("Volunteer: my signups", () => {
  test("signups made without logging in appear; change one, then all; unsubscribe", async ({ page }) => {
    const { email } = await createAccount("signups");
    await signUp(email, ACTIONS.publicAction.id, ACTIONS.editAction.id);
    await loginAsVolunteer(page, email);
    await expect(page.getByRole("heading", { name: "Meine Anmeldungen", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([ACTIONS.publicAction.title, ACTIONS.editAction.title]);
    await expect(page.getByText("Erna Kontakt").first()).toBeVisible();

    const dialog = page.getByRole("dialog");
    const edit = async (lastName: string, all: boolean) => {
      await cardOf(page, ACTIONS.publicAction.title).getByRole("button", { name: "Angaben ändern" }).click();
      await dialog.getByLabel("Nachname").fill(lastName);
      if (all) await dialog.getByLabel("Auch für alle meine anderen kommenden Aktionen ändern").check();
      await dialog.getByRole("button", { name: "Speichern" }).click();
      await expect(dialog).toHaveCount(0);
    };
    const lastNames = async () =>
      (await db.signup.findMany({ where: { email }, orderBy: { action: { date: "asc" } } })).map((s) => s.lastName);
    await edit("Einzeln", false);
    await expect(page.getByText("Sam Einzeln")).toBeVisible();
    expect(await lastNames()).toEqual(["Einzeln", "Signup"]);
    await edit("Alle", true);
    await expect(page.getByText("Sam Alle")).toHaveCount(2);
    expect(await lastNames()).toEqual(["Alle", "Alle"]);

    // The form says what is missing before anything is sent
    await cardOf(page, ACTIONS.publicAction.title).getByRole("button", { name: "Angaben ändern" }).click();
    await dialog.getByRole("textbox", { name: /^Telefonnummer/ }).fill("");
    await dialog.getByRole("button", { name: "Speichern" }).click();
    await expect(dialog.getByText("Bitte gib eine Telefonnummer oder einen Signal-Nutzernamen an")).toBeVisible();
    await dialog.getByRole("button", { name: "Abbrechen" }).click();

    await cardOf(page, ACTIONS.publicAction.title).getByRole("button", { name: "Von der Aktion abmelden" }).click();
    await expect(dialog.getByText(ACTIONS.publicAction.title)).toBeVisible();
    await dialog.getByRole("button", { name: "Jetzt abmelden" }).click();
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([ACTIONS.editAction.title]);
    expect(await db.signup.count({ where: { email } })).toBe(1);
    // For the daily summary of the contact
    const log = await db.emailLog.findMany({ where: { type: "UNSUBSCRIBE", recipientEmail: email } });
    expect(log).toMatchObject([{ actionId: ACTIONS.publicAction.id, status: "UNSUBSCRIBED: Sam Alle" }]);

    await page.getByRole("link", { name: "Für weitere Aktionen anmelden" }).click();
    await expect(page).toHaveURL("/de");
  });

  test("one volunteer can't reach the signups of another", async ({ page }) => {
    const other = await createAccount("other");
    await signUp(other.email, ACTIONS.editAction.id);
    const { id } = await db.signup.findFirstOrThrow({ where: { email: other.email } });
    await loginAsVolunteer(page, (await createAccount("curious")).email);
    await expect(page.getByText("Du bist gerade für keine kommende Aktion angemeldet.")).toBeVisible();
    const data = { firstName: "Eva", lastName: "Evil", phone: "0170 6666666" };
    expect((await page.request.patch(`/api/me/signups/${id}`, { data })).status()).toBe(404);
    expect((await page.request.delete(`/api/me/signups/${id}`)).status()).toBe(404);
    expect(await db.signup.findUnique({ where: { id } })).toMatchObject({ lastName: "Signup" });
  });

  test("the link in the emails leads straight to the page when logged in", async ({ page }) => {
    const { email } = await createAccount("from-mail");
    await loginAsVolunteer(page, email);
    await expect(page).toHaveURL("/de/manage/my-signups");
    await page.goto(`/my-signups?email=${encodeURIComponent(email)}`);
    await expect(page).toHaveURL("/de/manage/my-signups");
  });

  test("experts have the page too", async ({ page }) => {
    const account = await createAccount("expert-signs-up", await staff());
    await signUp(account.email, ACTIONS.editAction.id);
    await login(page, account);
    await page.getByRole("link", { name: "Meine Anmeldungen" }).click();
    await expect(page.getByRole("heading", { name: ACTIONS.editAction.title })).toBeVisible();
  });
});

test.describe("Volunteer: filled-in signup form", () => {
  test("sign up, remember the details, and find them in the next form", async ({ page }) => {
    const { email } = await createAccount("prefilled", { firstName: "Petra Maria", lastName: "Prefill" });
    await loginAsVolunteer(page, email);
    await expect(page).toHaveURL("/de/manage/my-signups");

    await page.goto(`/signup?actions=${ACTIONS.editAction.id}`);
    await expect(page.getByLabel("Vorname")).toHaveValue("Petra Maria");
    await expect(page.getByLabel("Nachname")).toHaveValue("Prefill");
    await expect(page.getByLabel("E-Mail")).toHaveValue(email);
    await expect(page.locator("#privacy-consent")).not.toBeChecked();
    await expect(page.getByLabel(REMEMBER)).not.toBeChecked();
    await page.getByRole("textbox", { name: /^Telefonnummer/ }).fill("0170 3434343");
    await page.getByLabel(REMEMBER).check();
    await page.locator("label[for=privacy-consent]").first().click();
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();
    await expect(page.getByText("Anmeldung erfolgreich!")).toBeVisible();
    expect(await stored(email)).toMatchObject({
      firstName: "Petra Maria",
      lastName: "Prefill",
      phone: "0170 3434343",
      signalName: null,
    });

    await page.goto(`/signup?actions=${ACTIONS.publicAction.id}`);
    await expect(page.getByRole("textbox", { name: /^Telefonnummer/ })).toHaveValue("0170 3434343");
    await expect(page.locator("#privacy-consent")).not.toBeChecked();

    // Signing up a friend changes nothing in the account
    await page.getByLabel("Vorname").fill("Frida");
    await page.getByLabel("E-Mail").fill(`friend${DOMAIN}`);
    await page.locator("label[for=privacy-consent]").first().click();
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();
    await expect(page.getByText("Anmeldung erfolgreich!")).toBeVisible();
    expect(await stored(email)).toMatchObject({ firstName: "Petra Maria", email });
    await page.getByRole("link", { name: "Meine Anmeldungen ansehen" }).click();
    await expect(page.getByRole("heading", { level: 3 })).toHaveText([ACTIONS.editAction.title]);

    // The embedded form is never filled in
    await page.goto(`/embed/actions/${ACTIONS.publicAction.id}`);
    await expect(page.getByLabel("Vorname")).toHaveValue("");
    await expect(page.getByLabel(REMEMBER)).toHaveCount(0);
  });

  test("details can be changed and removed in „Mein Konto“", async ({ page }) => {
    const { email } = await createAccount("details", { phone: "0170 9999999" });
    await loginAsVolunteer(page, email);
    await page.getByRole("link", { name: "Mein Konto" }).click();
    await page.getByLabel("Vorname").fill("Dora");
    await page.getByLabel("Nachname").fill("Von Details");
    await page.getByRole("textbox", { name: /^Telefonnummer/ }).fill("");
    await page.getByLabel("Signal-Nutzername").fill("dora.42");
    await page.getByRole("button", { name: "Angaben speichern" }).click();
    await expect(page.getByText("Deine Angaben wurden gespeichert.")).toBeVisible();
    // The menu shows the new name right away
    await expect(page.getByRole("complementary").getByText("Dora Von Details")).toBeVisible();
    expect(await stored(email)).toMatchObject({ firstName: "Dora", lastName: "Von Details", phone: null, signalName: "dora.42" });
  });
});

test.describe("Inactive volunteer accounts", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const cleanUp = async (page: Page) => {
    const headers = { Authorization: `Bearer ${e2eEnv.CRON_SECRET}` };
    const res = await page.request.post("/api/cron/cleanup-accounts", { headers });
    expect(res.ok()).toBe(true);
    return (await res.json()) as Record<string, number>;
  };
  /** Like keepAccountLink() in src/lib/account-cleanup.ts */
  const keepLink = (id: string, notice: Date) => {
    const payload = `${id}.${notice.getTime()}`;
    const signature = createHmac("sha256", e2eEnv.NEXTAUTH_SECRET).update(`keep-account:${payload}`).digest("base64url");
    return `/login/keep-account#token=${payload}.${signature}`;
  };

  test("a notice that can't be sent starts no deadline", async ({ page }) => {
    // The E2E mail server drops every mail
    const { email } = await createAccount("no-notice", { lastActiveAt: ago(400) });
    expect(await cleanUp(page)).toEqual({ notices: 0, reminders: 0, deleted: 0, failed: 1 });
    expect(await db.emailLog.count({ where: { type: "ACCOUNT_DELETION_NOTICE", recipientEmail: email } })).toBe(1);
    expect(await stored(email)).toMatchObject({ deletionNoticeSentAt: null });
    await db.user.delete({ where: { email } });
  });

  test("deletes after both emails, but no staff and nobody who just logged in", async ({ page }) => {
    const due = { lastActiveAt: ago(400), deletionNoticeSentAt: ago(31), deletionReminderSentAt: ago(8) };
    const gone = await createAccount("gone", due);
    const expert = await createAccount("inactive-expert", { ...(await staff()), ...due });
    const back = await createAccount("back", due);
    await signUp(gone.email, ACTIONS.editAction.id);
    await loginAsVolunteer(page, back.email);
    await expect(page).toHaveURL("/de/manage/my-signups");
    expect(await stored(back.email)).toMatchObject({ deletionNoticeSentAt: null, deletionReminderSentAt: null });

    expect(await cleanUp(page)).toEqual({ notices: 0, reminders: 0, deleted: 1, failed: 0 });
    expect(await db.user.count({ where: { email: gone.email } })).toBe(0);
    expect(await db.signup.count({ where: { email: gone.email } })).toBe(1);
    await stored(expert.email);
    await stored(back.email);
  });

  test.describe(() => {
    test.use({ allowedErrors: [NOT_FOUND] });

    test("„Konto behalten“: opening the link changes nothing, one click keeps the account", async ({ page }) => {
      const notice = ago(5);
      const { email } = await createAccount("kept", { lastActiveAt: ago(400), deletionNoticeSentAt: notice });
      const { id } = await stored(email);
      await page.goto(keepLink(id, notice));
      await expect(page.getByRole("button", { name: "Konto behalten" })).toBeVisible();
      await expect(page.getByText(email)).toHaveCount(0);
      expect(await stored(email)).toMatchObject({ deletionNoticeSentAt: notice });

      await page.getByRole("button", { name: "Konto behalten" }).click();
      await expect(page.getByRole("heading", { name: "Dein Konto bleibt bestehen" })).toBeVisible();
      const kept = await stored(email);
      expect(kept.deletionNoticeSentAt).toBeNull();
      expect(kept.lastActiveAt!.getTime()).toBeGreaterThan(ago(1).getTime());
      // Not logged in
      await page.goto("/manage/account");
      await expect(page).toHaveURL("/de/login");

      await page.goto(keepLink(id, notice));
      await page.getByRole("button", { name: "Konto behalten" }).click();
      await expect(page.getByRole("heading", { name: "Dieser Link funktioniert nicht mehr" })).toBeVisible();
    });
  });
});

test.describe("Volunteer: signing up without an account", () => {
  test("stays possible and creates no account", async ({ request }) => {
    const email = `no-account${DOMAIN}`;
    const res = await request.post("/api/signups", {
      data: { actionIds: [ACTIONS.editAction.id], firstName: "Ohne", lastName: "Konto", email, phone: "0170 6666666", privacy: true },
    });
    expect(res.ok()).toBe(true);
    expect(await db.signup.count({ where: { email } })).toBe(1);
    expect(await db.user.count({ where: { email } })).toBe(0);
  });
});

test.describe("Volunteer: narrow screens", () => {
  test("no page is wider than its screen", async ({ page }) => {
    const { email } = await createAccount("a-rather-long-address-for-a-small-phone", { consentAt: null, consentVersion: null });
    const { email: expert } = await createAccount("an-expert-with-a-long-address", {
      ...(await staff()),
      consentAt: null,
      consentVersion: null,
    });
    const fits = async (step: string) =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), step).toBe(0);

    for (const [step, address] of [
      ["volunteer with consent box", email],
      ["expert with consent box", expert],
      ["new account", `a-rather-long-address-without-an-account${DOMAIN}`],
    ]) {
      const open = async () => {
        await page.goto("about:blank");
        await page.goto(await loginLink(address));
        await expect(page.getByLabel(CONSENT)).toBeVisible();
      };
      await atEveryWidth(page, open, (width) => fits(`${step} at ${width}px`));
    }

    await db.signup.create({
      data: {
        chapterId: FIRST_CHAPTER_ID,
        actionId: ACTIONS.editAction.id,
        email: VOLUNTEER.email,
        firstName: "Vera-Marie-Antoinette",
        lastName: "Freiwillig-von-und-zu-Langenfeld",
        signalName: "vera_marie_antoinette_12345678901.123456",
      },
    });
    await loginAsVolunteer(page, VOLUNTEER.email);
    await expect(page).toHaveURL("/de/manage/my-signups");
    const main = page.locator("main");
    const dialog = page.getByRole("dialog");
    const contentFits = async (content: Locator, step: string) =>
      expect(await content.evaluate((e) => e.scrollWidth - e.clientWidth), step).toBe(0);

    for (const button of ["Angaben ändern", "Von der Aktion abmelden"]) {
      const open = async () => {
        await page.goto("/manage/my-signups");
        await page.getByRole("button", { name: button }).click();
      };
      await atEveryWidth(page, open, async (width) => {
        await fits(`my signups at ${width}px`);
        await contentFits(main, `my signups at ${width}px`);
        await contentFits(dialog, `${button} at ${width}px`);
      });
    }

    const openSignup = async () => {
      await page.goto(`/signup?actions=${ACTIONS.editAction.id}`);
      await expect(page.getByLabel(REMEMBER)).toBeVisible();
    };
    await atEveryWidth(page, openSignup, (width) => fits(`signup form at ${width}px`));

    const openKeepAccount = async () => {
      await page.goto("/login/keep-account#token=x");
      await expect(page.getByRole("button", { name: "Konto behalten" })).toBeVisible();
    };
    await atEveryWidth(page, openKeepAccount, (width) => fits(`keep account at ${width}px`));

    const openAccount = async () => {
      await page.goto("/manage/account");
      await expect(page.getByRole("heading", { name: "Konto löschen" })).toBeVisible();
    };
    await atEveryWidth(page, openAccount, async (width) => {
      await fits(`account at ${width}px`);
      await contentFits(main, `content at ${width}px`);
    });
    const openDialog = () => page.getByRole("button", { name: "Konto löschen" }).click();
    await atEveryWidth(page, openDialog, (width) => contentFits(dialog, `dialog at ${width}px`));
  });
});
