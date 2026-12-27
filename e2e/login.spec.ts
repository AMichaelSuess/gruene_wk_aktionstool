/**
 * Login of staff: email link and password, trusted browser, forced password
 * change. Runs against the real NextAuth callback and a real database, which
 * the unit tests replace with mocks.
 *
 * Uses its own accounts, because the changes here end all sessions of an
 * account. The login limits are per IP and shared by all tests: at most 19
 * failed logins in this file.
 */
import bcrypt from "bcryptjs";
import type { APIRequestContext, Page } from "@playwright/test";
import type { Role } from "@prisma/client";
import { db, expect, test } from "./test";
import { ADMIN } from "./fixtures";
import { login, loginLink, passwordLink, submitPassword } from "./login";

const PASSWORD = "e2e-login-password";
const COULD_NOT_LOG_IN = "Die Anmeldung hat nicht geklappt.";
const LINK_USED_UP = "Dieser Link funktioniert nicht mehr";
const NOT_FOUND = /status of 404/;

/** A fresh account, so no test depends on another one */
async function createAccount(name: string, data: { role?: Role; active?: boolean; mustChangePassword?: boolean } = {}) {
  const email = `${name}@login.e2e.test`;
  const account = { name: `Login ${name}`, password: await bcrypt.hash(PASSWORD, 4), role: "EXPERT" as Role, ...data };
  await db.user.deleteMany({ where: { email } });
  await db.loginToken.deleteMany({ where: { email } });
  await db.user.create({ data: { email, ...account } });
  return { email, password: PASSWORD };
}

// Leave the data as the other specs expect it
test.afterAll(async () => {
  await db.user.deleteMany({ where: { email: { endsWith: "@login.e2e.test" } } });
  await db.loginToken.deleteMany();
});

async function requestLink(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-Mail").fill(email);
  await page.getByRole("button", { name: "Weiter" }).click();
}

/** Calls the NextAuth callback like an attacker would, without the pages. Returns whether there is a session. */
async function callCallback(request: APIRequestContext, fields: Record<string, string>): Promise<boolean> {
  const { csrfToken } = (await (await request.get("/api/auth/csrf")).json()) as { csrfToken: string };
  await request.post("/api/auth/callback/credentials", {
    form: { ...fields, csrfToken },
    headers: { "X-Auth-Return-Redirect": "1" },
  });
  const session = (await (await request.get("/api/auth/session")).json()) as { user?: unknown } | null;
  return !!session?.user;
}

const tokenOf = (link: string) => link.split("#token=")[1];

test.describe("Login: requesting the link", () => {
  test("same page for known, unknown and inactive addresses; only the known one gets a link", async ({ page }) => {
    const known = await createAccount("known");
    const inactive = await createAccount("inactive", { active: false });
    const snapshots: string[] = [];
    for (const email of [known.email, inactive.email, "nobody@login.e2e.test"]) {
      await requestLink(page, email);
      await expect(page.getByText("Wenn es zu dieser Adresse ein Konto gibt")).toBeVisible();
      snapshots.push((await page.locator("body").ariaSnapshot()).replace(email, "<EMAIL>"));
    }
    expect(snapshots[1]).toBe(snapshots[0]);
    expect(snapshots[2]).toBe(snapshots[0]);

    await expect.poll(() => db.emailLog.count({ where: { type: "LOGIN_LINK", recipientEmail: known.email } })).toBe(1);
    expect(await db.loginToken.count({ where: { email: { endsWith: "@login.e2e.test" } } })).toBe(1);
    expect(await db.emailLog.count({ where: { type: "LOGIN_LINK" } })).toBe(1);
  });

  test("a mistyped address can be corrected", async ({ page }) => {
    await requestLink(page, "tippfehler@login.e2e.test");
    await page.getByRole("button", { name: "Andere Adresse eingeben" }).click();
    await expect(page.getByLabel("E-Mail")).toHaveValue("tippfehler@login.e2e.test");
  });
});

test.describe("Login: link and password", () => {
  test("the server refuses each step on its own", async ({ request }) => {
    for (const role of ["EXPERT", "ADMIN"] as const) {
      const { email, password } = await createAccount(`direct-${role.toLowerCase()}`, { role });
      const token = tokenOf(await loginLink(email));
      expect(await callCallback(request, { email, password }), "password alone").toBe(false);
      expect(await callCallback(request, { token }), "link alone").toBe(false);
      expect(await callCallback(request, { token, email, password: "" }), "link without password").toBe(false);
      expect(await callCallback(request, { token, password: "wrong" }), "link and wrong password").toBe(false);
      expect(await callCallback(request, { token, password }), "link and password").toBe(true);
      // Log out for the next role
      const { csrfToken } = (await (await request.get("/api/auth/csrf")).json()) as { csrfToken: string };
      await request.post("/api/auth/signout", { form: { csrfToken } });
    }
  });

  test("parallel logins with one link: only one gets a session", async ({ playwright, baseURL }) => {
    const { email, password } = await createAccount("parallel");
    const token = tokenOf(await loginLink(email));
    const contexts = await Promise.all(Array.from({ length: 4 }, () => playwright.request.newContext({ baseURL })));
    const results = await Promise.all(contexts.map((context) => callCallback(context, { token, password })));
    expect(results.filter(Boolean)).toHaveLength(1);
    await Promise.all(contexts.map((context) => context.dispose()));
  });

  test("a wrong password shows an error, the link still works afterwards", async ({ page }) => {
    const account = await createAccount("typo");
    await login(page, { ...account, password: "wrong-password" });
    await expect(page.getByText(COULD_NOT_LOG_IN)).toBeVisible();
    await expect(page.getByLabel("Passwort", { exact: true })).toHaveValue("");
    await submitPassword(page, account.password);
    await expect(page).toHaveURL("/manage/actions");
  });

  test("the token doesn't end up in a cookie", async ({ page }) => {
    const link = await loginLink((await createAccount("cookie")).email);
    await page.goto(link);
    await submitPassword(page, PASSWORD);
    await expect(page).toHaveURL("/manage/actions");
    expect(JSON.stringify(await page.context().cookies())).not.toContain(tokenOf(link));
  });

  test("the session lasts 7 days", async ({ page }) => {
    await login(page, await createAccount("duration"));
    await expect(page).toHaveURL("/manage/actions");
    const session = (await page.context().cookies()).find((c) => c.name === "authjs.session-token");
    const days = (session!.expires - Date.now() / 1000) / (24 * 60 * 60);
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
  });
});

test.describe("Login: links that no longer work", () => {
  test.use({ allowedErrors: [NOT_FOUND] });

  test("used, expired, made-up and missing", async ({ page }) => {
    const account = await createAccount("used");
    const used = await loginLink(account.email);
    await page.goto(used);
    await submitPassword(page, account.password);
    await expect(page).toHaveURL("/manage/actions");

    const expired = await loginLink(account.email, new Date(Date.now() - 1000));
    for (const link of [used, expired, `/login/confirm#token=${"f".repeat(64)}`, "/login/confirm"]) {
      await page.goto("about:blank");
      await page.goto(link);
      await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
      await expect(page.getByLabel("Passwort", { exact: true })).toHaveCount(0);
    }
    await page.getByRole("link", { name: "Neuen Link anfordern" }).click();
    await expect(page).toHaveURL("/login");
  });

  test("a link expires while the page is open", async ({ page }) => {
    const account = await createAccount("late");
    await page.goto(await loginLink(account.email));
    await expect(page.getByLabel("Passwort", { exact: true })).toBeVisible();
    await db.loginToken.updateMany({ where: { email: account.email }, data: { expiresAt: new Date(0) } });
    await submitPassword(page, account.password);
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
  });

  test("after 5 wrong passwords", async ({ page }) => {
    const account = await createAccount("guess");
    await page.goto(await loginLink(account.email));
    for (let i = 1; i <= 4; i++) {
      await submitPassword(page, "wrong-password");
      await expect(page.getByText(COULD_NOT_LOG_IN)).toBeVisible();
    }
    await submitPassword(page, "wrong-password");
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
  });
});

const TRUST = "Auf diesem Gerät 30 Tage lang nur nach dem Passwort fragen";

test.describe("Login: trusted browser", () => {
  test("asks only for the password, until the password changes", async ({ page }) => {
    const account = await createAccount("trusted");
    await page.goto(await loginLink(account.email));
    await expect(page.getByLabel(TRUST)).not.toBeChecked();
    await page.getByLabel(TRUST).check();
    await submitPassword(page, account.password);
    await expect(page).toHaveURL("/manage/actions");

    const cookie = (await page.context().cookies()).find((c) => c.name === "trusted-browser");
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });

    await page.getByRole("button", { name: "Abmelden" }).click();
    await expect(page).toHaveURL("/");

    await requestLink(page, account.email);
    await expect(page.getByText("Auf diesem Gerät brauchst du gerade keine E-Mail")).toBeVisible();
    await submitPassword(page, "wrong-password");
    await expect(page.getByText(COULD_NOT_LOG_IN)).toBeVisible();
    await submitPassword(page, account.password);
    await expect(page).toHaveURL("/manage/actions");

    // Another account in the same browser needs its email
    await requestLink(page, ADMIN.email);
    await expect(page.getByRole("heading", { name: "Schau in dein Postfach" })).toBeVisible();

    await db.user.update({ where: { email: account.email }, data: { sessionVersion: { increment: 1 } } });
    await requestLink(page, account.email);
    await expect(page.getByRole("heading", { name: "Schau in dein Postfach" })).toBeVisible();
    // Without the session from the login above, which ends within 5 minutes
    await page.context().clearCookies({ name: "authjs.session-token" });
    expect(await callCallback(page.request, { email: account.email, password: account.password })).toBe(false);
  });
});

test.describe("Login: choosing a password with a link", () => {
  test.use({ allowedErrors: [NOT_FOUND] });
  const own = "my-own-password-2";
  const newPassword = (page: Page) => page.getByLabel(/^Neues Passwort(?! wiederholen)/);

  test("an invited person chooses a password and is logged in", async ({ page }) => {
    const { email } = await createAccount("invited", { mustChangePassword: true });
    const link = await passwordLink(email);
    await page.goto(link);
    await expect(page.getByText(email)).toBeVisible();
    await newPassword(page).fill(own);
    await page.getByLabel("Neues Passwort wiederholen").fill("something-else-1");
    await page.getByRole("button", { name: "Speichern und anmelden" }).click();
    await expect(page.getByText("Die beiden Passwörter stimmen nicht überein.")).toBeVisible();

    await page.getByLabel("Neues Passwort wiederholen").fill(own);
    await page.getByRole("button", { name: "Speichern und anmelden" }).click();
    // Straight to the start page, without the forced change
    await expect(page).toHaveURL("/manage/actions");
    expect(JSON.stringify(await page.context().cookies())).not.toContain(tokenOf(link));

    // The link worked once; the password works from now on
    await page.goto("about:blank");
    await page.goto(link);
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
    await page.context().clearCookies();
    await login(page, { email, password: own });
    await expect(page).toHaveURL("/manage/actions");
  });

  test("a new password ends the trust of other browsers", async ({ page, browser, baseURL }) => {
    const account = await createAccount("forgot");
    const other = await browser.newContext({ baseURL });
    const otherPage = await other.newPage();
    await otherPage.goto(await loginLink(account.email));
    await otherPage.getByLabel(TRUST).check();
    await submitPassword(otherPage, account.password);
    await expect(otherPage).toHaveURL("/manage/actions");

    await page.goto(await passwordLink(account.email));
    await newPassword(page).fill(own);
    await page.getByLabel("Neues Passwort wiederholen").fill(own);
    await page.getByRole("button", { name: "Speichern und anmelden" }).click();
    await expect(page).toHaveURL("/manage/actions");

    await requestLink(otherPage, account.email);
    await expect(otherPage.getByRole("heading", { name: "Schau in dein Postfach" })).toBeVisible();
    await other.close();
  });
});

test.describe("Login: password set by the emergency script", () => {
  test("must be changed before anything else", async ({ page }) => {
    const account = await createAccount("temporary", { mustChangePassword: true });
    await login(page, account);
    await expect(page).toHaveURL("/manage/account");
    await expect(page.getByText("Bitte wähle zuerst ein eigenes Passwort.")).toBeVisible();

    for (const path of ["/manage/actions", "/manage/statistics", "/manage/users"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/manage/account");
    }
    await page.getByRole("link", { name: "Statistik" }).click();
    await expect(page).toHaveURL("/manage/account");

    const own = "my-own-password-1";
    await page.getByLabel("Aktuelles Passwort").fill(account.password);
    await page.getByLabel(/^Neues Passwort(?! wiederholen)/).fill(own);
    await page.getByLabel("Neues Passwort wiederholen").fill(own);
    await page.getByRole("button", { name: "Passwort ändern" }).click();
    await expect(page).toHaveURL("/login?passwordChanged=1");
    await expect(page.getByText("Dein Passwort wurde geändert.")).toBeVisible();
    await expect
      .poll(() => db.emailLog.count({ where: { type: "ACCOUNT_NOTICE", recipientEmail: account.email } }))
      .toBe(1);

    await login(page, { ...account, password: own });
    await expect(page).toHaveURL("/manage/actions");
  });
});

test.describe("Login: narrow screens", () => {
  test.use({ allowedErrors: [NOT_FOUND] });

  test("no login page and not the privacy page is wider than a small phone", async ({ page }) => {
    const { email } = await createAccount("a-rather-long-address-for-a-small-phone");
    await page.setViewportSize({ width: 320, height: 700 });
    const expectFits = async (step: string) =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), step).toBe(0);

    await page.goto("/login");
    await expectFits("address");
    await requestLink(page, email);
    await expect(page.getByText("Keine E-Mail bekommen?")).toBeVisible();
    await expectFits("check your email");
    await page.goto(await loginLink(email));
    await expect(page.getByLabel("Passwort", { exact: true })).toBeVisible();
    await expectFits("password");
    await page.goto("about:blank");
    await page.goto("/login/confirm");
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
    await expectFits("used link");
    await page.goto(await passwordLink(email));
    await expect(page.getByRole("heading", { name: "Passwort wählen" })).toBeVisible();
    await expectFits("choose a password");
    await page.goto("about:blank");
    await page.goto("/login/set-password");
    await expect(page.getByRole("heading", { name: LINK_USED_UP })).toBeVisible();
    await expectFits("used password link");
    await page.goto("/privacy");
    await expectFits("privacy page");
  });
});
