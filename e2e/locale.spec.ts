/**
 * Addresses with and without a language: old links still work, access rules
 * hold for every prefix, and links stay in the language of the page.
 */
import { ACTIONS, ADMIN, EXPERT } from "./fixtures";
import { login, loginLink, submitPassword } from "./login";
import { expect, test } from "./test";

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
  await submitPassword(page, ADMIN.password);
  await expect(page).toHaveURL("/en/manage/actions");
  await page.getByRole("complementary").getByRole("link", { name: "Teams" }).click();
  await expect(page).toHaveURL("/en/manage/teams");
  // Not a page for this admin
  await page.goto("/en/manage/chapter");
  await expect(page).toHaveURL("/en/manage/actions");
  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(page).toHaveURL("/en");
  await expect(page.getByRole("banner")).toBeVisible();
  // Nothing was remembered: without a language it is German again
  await page.goto("/login");
  await expect(page).toHaveURL("/de/login");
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
