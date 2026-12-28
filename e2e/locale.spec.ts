/**
 * Addresses with and without a language: old links still work, access rules
 * hold for every prefix, and links stay in the language of the page.
 */
import { ACTIONS, ADMIN, EXPERT } from "./fixtures";
import { login, loginLink, submitPassword } from "./login";
import { db, expect, test } from "./test";

const { publicAction } = ACTIONS;

/** What the server answers to the address itself */
const LOCATIONS: [address: string, location: string][] = [
  ["/", "/de"],
  [`/signup?actions=${publicAction.id}&x=a%2Bb+c`, `/de/signup?actions=${publicAction.id}&x=a%2Bb+c`],
  ["/unsubscribe?token=a1%2Bb2%3D", "/de/unsubscribe?token=a1%2Bb2%3D"],
  [`/embed/actions/${publicAction.id}`, `/de/embed/actions/${publicAction.id}`],
  ["/manage/chapter", "/de/manage/chapter"],
  ["/de/manage/chapter", "/de/login"],
  ["/en/manage/chapter", "/en/login"],
  ["/en/manage", "/en/login"],
  ["/fr/manage/chapter", "/de/fr/manage/chapter"],
];

test("addresses without a language are redirected on the same site only", async ({ page }) => {
  for (const [address, location] of LOCATIONS) {
    const res = await page.request.get(address, { maxRedirects: 0, headers: { "X-Forwarded-Host": "evil.example" } });
    expect(res.status(), address).toBe(307);
    // A path without a host: the browser can't leave the site
    expect(res.headers().location, address).toBe(location);
  }
});

test("other spellings of a protected page don't open it", async ({ page }) => {
  for (const address of ["/de/%6danage/teams", "/%64e/manage/teams", "/DE/manage/teams", "/fonts/manage/teams", "/x.png/manage/teams", "/de/de/manage/teams"]) {
    expect((await page.request.get(address)).status(), address).toBe(404);
  }
  // Next.js joins the slashes first, then the login is asked for
  expect((await page.request.get("/de//manage/teams")).url()).toMatch(/\/de\/login$/);
});

test.describe("an address without a page", () => {
  test.use({ allowedErrors: [/status of 404/] });

  test("says so in the language of the address and leads to the start page", async ({ page }) => {
    for (const [language, title, link] of [
      ["de", "Diese Seite gibt es nicht", "Zur Startseite"],
      ["en", "This page does not exist", "To the home page"],
    ]) {
      expect((await page.goto(`/${language}/no/such-page`))?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await page.getByRole("link", { name: link }).click();
      await expect(page).toHaveURL(`/${language}`);
    }
  });
});

test("files and the API have no language", async ({ page }) => {
  for (const address of ["/favicon.ico", "/logo.png", "/api/health", "/api/districts"]) {
    expect((await page.request.get(address, { maxRedirects: 0 })).status(), address).toBe(200);
  }
});

test("a login link from an old email keeps its token across the redirect", async ({ page }) => {
  const link = await loginLink(EXPERT.email);
  await page.goto(link);
  await expect(page).toHaveURL(`/de${link}`);
  await submitPassword(page, EXPERT.password);
  await expect(page).toHaveURL("/de/manage/actions");
});

test("someone who opens an address in English stays there", async ({ page }) => {
  await page.goto(`/en${await loginLink(ADMIN.email)}`);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByLabel("Password", { exact: true }).fill(ADMIN.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("/en/manage/actions");
  await page.getByRole("complementary").getByRole("link", { name: "Teams" }).click();
  await expect(page).toHaveURL("/en/manage/teams");
  // Not a page for this admin
  await page.goto("/en/manage/chapter");
  await expect(page).toHaveURL("/en/manage/actions");
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/en");
  await expect(page.getByRole("banner")).toBeVisible();
  // Nothing was remembered: without a language it is German again
  await page.goto("/login");
  await expect(page).toHaveURL("/de/login");
});

test("a signup in English is remembered, and its calendar entry is English", async ({ page }) => {
  const email = "english@e2e.test";
  await page.goto(`/en/signup?actions=${publicAction.id}`);
  await page.getByLabel("First name").fill("Emma");
  await page.getByLabel("Last name").fill("English");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: /^Phone number/ }).fill("0170 6666666");
  await page.locator('label[for="privacy-consent"]').first().click();
  await page.getByRole("button", { name: "Sign up now" }).click();
  await expect(page.getByText("You are signed up!")).toBeVisible();
  expect((await db.signup.findFirst({ where: { email } }))?.locale).toBe("EN");

  const ics = await page.getByRole("link", { name: "Add to my calendar" }).getAttribute("href");
  // Long lines are folded
  const text = (await (await page.request.get(ics!)).text()).replace(/\r\n /g, "");
  expect(text).toContain("If anything about the action changes");
});

test("someone who creates an account in English agrees to the English text", async ({ page }) => {
  const email = "english-account@e2e.test";
  await page.goto(`/en${await loginLink(email)}`);
  await page.getByLabel("First name").fill("Emma");
  await page.getByLabel(/^Yes, I agree: BÜNDNIS 90/).check();
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page).toHaveURL("/en/manage/my-signups");
  expect(await db.user.findUnique({ where: { email } })).toMatchObject({ locale: "EN", consentVersion: "2026-12-en" });
  await db.user.delete({ where: { email } });
});

test("the legal pages are in the language of the address, and the English ones lead to the binding text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [address, english, german] of [
    ["privacy", "Privacy policy", "Datenschutzerklärung"],
    ["imprint", "Imprint", "Impressum"],
  ]) {
    await page.goto(`/en/${address}`);
    await expect(page.getByRole("heading", { name: english, level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), address).toBe(0);
    await page.getByRole("link", { name: "German version" }).click();
    await expect(page).toHaveURL(`/de/${address}`);
    await expect(page.getByRole("heading", { name: german, level: 1 })).toBeVisible();
  }
});

test("downloads have the language of the page", async ({ page }) => {
  await login(page, ADMIN);
  await expect(page).toHaveURL("/de/manage/actions");
  for (const [address, link, fileName] of [
    ["/en/manage/statistics", "Export statistics", "statistics.xlsx"],
    ["/de/manage/statistics", "Auswertung exportieren", "auswertung.xlsx"],
    ["/en/manage/actions/new", "Download the template", "actions-template.xlsx"],
    ["/de/manage/actions/new", "Vorlage herunterladen", "aktionen-vorlage.xlsx"],
  ]) {
    await page.goto(address);
    const importTab = page.getByRole("button", { name: /Excel/ });
    if (address.endsWith("/new")) await importTab.first().click();
    const href = await page.getByRole("link", { name: link }).getAttribute("href");
    const response = await page.request.get(href!);
    expect(response.headers()["content-disposition"], address).toBe(`attachment; filename="${fileName}"`);
  }
});

test("experts have the same limits in both languages", async ({ page }) => {
  await login(page, EXPERT);
  await expect(page).toHaveURL("/de/manage/actions");
  for (const language of ["de", "en"]) {
    for (const address of ["teams", "districts", "users/new", "chapter"]) {
      await page.goto(`/${language}/manage/${address}`);
      await expect(page, address).toHaveURL(`/${language}/manage/actions`);
    }
  }
});
