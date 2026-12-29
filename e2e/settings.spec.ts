/**
 * The settings of the chapter: the page for platform admins, and the same
 * running build as another chapter, only with other settings.
 *
 * Runs after all other specs and creates its own account: the user list and
 * the statistics in the golden masters must not count it.
 */
import type { Browser, Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { BERLIN_MITTE_ENV, LEIPZIG_ENV } from "../src/__tests__/chapter-fixtures";
import { LOCALES } from "../src/i18n/locales";
import { FIRST_CHAPTER_ID, readChapterVariables, type Env } from "../src/lib/chapter-import";
import { CONSENT_VERSIONS, consentFields } from "../src/lib/consent";
import { ACTIONS } from "./fixtures";
import { expectGoldenPage } from "./golden";
import { LOADING, expectFitsEveryWidth } from "./helpers";
import { login } from "./login";
import { as } from "./people";
import { db, expect, test } from "./test";

const PLATFORM_ADMIN = { email: "platform-admin@e2e.test", password: "platform-admin-1" };
const STATE = "e2e/.auth/platform-admin.json";
const EMBED_PATH = `/embed/actions/${ACTIONS.publicAction.id}`;

/** Changes the settings the way the page does, so the running server uses them at once */
async function applySettings(page: Page, env: Env, extra: Record<string, unknown> = {}) {
  const read = readChapterVariables(env);
  if (!read.ok) throw new Error(read.problems.join("\n"));
  const privacyPolicyDate = read.settings.privacyPolicyDate?.toISOString().slice(0, 7) ?? null;
  const res = await page.request.put("/api/chapter", {
    data: { ...read.settings, privacyPolicyDate, ...extra },
    headers: { Origin: new URL(test.info().project.use.baseURL!).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
}

async function asPlatformAdmin(browser: Browser, run: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: STATE, baseURL: test.info().project.use.baseURL });
  await run(await context.newPage());
  await context.close();
}

/** The text of the page without the credit in the footer, which names the authors of the app in every chapter */
async function textOf(page: Page): Promise<string> {
  const text = await page.locator("body").innerText();
  return text.replace(/(auf Basis des Aktionstools von|based on the action tool of) .*/, "");
}

test.describe.configure({ mode: "serial" });

test("log in as platform admin", async ({ page }) => {
  await db.user.create({
    data: {
      email: PLATFORM_ADMIN.email,
      firstName: "Petra",
      lastName: "Plattform",
      password: await bcrypt.hash(PLATFORM_ADMIN.password, 4),
      ...as("ADMIN"),
      platformAdmin: true,
      ...consentFields(CONSENT_VERSIONS.de),
    },
  });
  await login(page, PLATFORM_ADMIN);
  await expect(page).toHaveURL("/de/manage/actions");
  await page.context().storageState({ path: STATE });
});

test.describe("other admins", () => {
  test.use({ storageState: "e2e/.auth/admin.json" });

  test("see no settings", async ({ page }) => {
    await page.goto("/manage/chapter");
    await expect(page).toHaveURL("/de/manage/actions");
    await expect(page.getByRole("complementary").getByRole("link", { name: "Teams" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Kreisverband" })).toHaveCount(0);
    expect((await page.request.get("/api/chapter")).status()).toBe(403);
  });
});

test.describe("experts", () => {
  test.use({ storageState: "e2e/.auth/expert.json" });

  test("see who is a platform admin", async ({ page }) => {
    await page.goto("/manage/users");
    const row = page.getByRole("row").filter({ hasText: PLATFORM_ADMIN.email });
    await expect(row.getByText("Plattform-Admin", { exact: true })).toBeVisible();
  });
});

test.describe("settings page", () => {
  test.use({ storageState: STATE });

  test("platform-admin-settings", async ({ page }) => {
    for (const locale of LOCALES) await expectGoldenPage(page, `/${locale}/manage/chapter`, "platform-admin-settings");
  });

  test("the person is called platform admin everywhere", async ({ page }) => {
    const { id } = await db.user.findUniqueOrThrow({ where: { email: PLATFORM_ADMIN.email } });
    await page.goto("/manage/account");
    await expect(page.getByRole("complementary").getByText("Angemeldet als Plattform-Admin")).toBeVisible();
    await expect(page.getByRole("main").getByText("Rolle: Plattform-Admin")).toBeVisible();
    await page.goto("/manage/users");
    const row = page.getByRole("row").filter({ hasText: PLATFORM_ADMIN.email });
    await expect(row.getByText("Plattform-Admin", { exact: true })).toBeVisible();
    await page.goto(`/manage/users/${id}`);
    await expect(page.getByLabel("Rolle").locator("option:checked")).toHaveText("Plattform-Admin");
  });

  test("fits every width", async ({ page }) => {
    // The user list, too: "Plattform-Admin" is the longest badge in it
    await expectFitsEveryWidth(page, ["/de", "/en"].flatMap((l) => [`${l}/manage/chapter`, `${l}/manage/users`, `${l}/manage/account`]));
  });

  test("a change shows at once and leaves the other settings alone", async ({ page }) => {
    const where = { id: FIRST_CHAPTER_ID };
    const before = await db.chapter.findUniqueOrThrow({ where });
    await page.goto("/manage/actions");
    await page.getByRole("complementary").getByRole("link", { name: "Kreisverband" }).click();
    await page.getByLabel("Voller Name").fill("Grüne Teststadt");
    await expect(page.getByText("Dieser Name steht auch in der Einwilligung für Konten.")).toBeVisible();
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Die Einstellungen sind gespeichert.")).toBeVisible();

    const after = await db.chapter.findUniqueOrThrow({ where });
    expect(after).toEqual({ ...before, fullName: "Grüne Teststadt", updatedAt: after.updatedAt });
    await page.goto("/");
    await expect(page.getByRole("banner")).toContainText("Grüne Teststadt");
  });

  test.describe("with a mistake", () => {
    test.use({ allowedErrors: [/status of 400/] });

    test("names the field and saves nothing", async ({ page }) => {
      await page.goto("/manage/chapter");
      const before = await db.chapter.findFirstOrThrow();
      await page.getByLabel("Link zum Impressum").fill("javascript:alert(1)");
      await page.getByRole("button", { name: "Speichern" }).click();
      await expect(page.getByText("Nicht gespeichert. Bitte prüfe: Link zum Impressum")).toBeVisible();
      expect(await db.chapter.findFirstOrThrow()).toEqual(before);
    });
  });
});

test.describe("the same build as Leipzig", () => {
  test.beforeAll(async ({ browser }) => {
    await asPlatformAdmin(browser, (page) => applySettings(page, LEIPZIG_ENV, { embedDomains: ["https://allowed.example"] }));
  });
  test.afterAll(async ({ browser }) => {
    await asPlatformAdmin(browser, (page) => applySettings(page, BERLIN_MITTE_ENV));
  });

  test("home page: name, design, campaign text and words for the districts", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "emerald");
    await expect(page).toHaveTitle(/Leipzig/);
    await expect(page.getByRole("banner")).toContainText("Leipzig");
    await expect(page.getByText(ACTIONS.publicAction.title)).toBeVisible();
    const text = await textOf(page);
    expect(text).toContain("Mach mit im Wahlkampf!");
    expect(text).toContain("Stadtbezirk");
    expect(text).not.toMatch(/Wahlkreis|Berlin-Mitte/);
  });

  test("the same in English, with the English words for the districts", async ({ page }) => {
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "emerald");
    await expect(page.getByText(ACTIONS.publicAction.title)).toBeVisible();
    const text = await textOf(page);
    expect(text).toContain("Join our campaign!");
    expect(text).toMatch(/city district/i);
    expect(text).not.toMatch(/electoral district|Wahlkreis|Stadtbezirk|Berlin-Mitte/i);
  });

  test("campaign text and default language from the settings page", async ({ browser, page }) => {
    await asPlatformAdmin(browser, async (admin) => {
      await admin.goto("/en/manage/chapter");
      await admin.getByLabel("Heading of the home page (English)").fill("Hello Leipzig!");
      await admin.getByLabel("Default language").selectOption("English");
      await admin.getByRole("button", { name: "Save" }).click();
      await expect(admin.getByText("The settings are saved.")).toBeVisible();
    });
    // Not translated: the same text is better than a general one
    for (const locale of LOCALES) {
      await page.goto(`/${locale}`);
      await expect(page.getByText("Hello Leipzig!")).toBeVisible();
    }
    // The browser of the visitor is German, which doesn't count here
    await page.goto(EMBED_PATH);
    await expect(page).toHaveURL(`/en${EMBED_PATH}`);
  });

  for (const [path, german, english] of [
    ["/imprint", "Impressum", "Imprint"],
    ["/privacy", "Datenschutzerklärung", "Privacy policy"],
    ["/login", "Anmelden", "Log in"],
    [`/signup?actions=${ACTIONS.publicAction.id}`, ACTIONS.publicAction.title, ACTIONS.publicAction.title],
  ]) {
    test(`${path} names only Leipzig`, async ({ page }) => {
      for (const [address, shown, foreign] of [
        [path, german, /Wahlkreis|Berlin-Mitte/],
        [`/en${path}`, english, /electoral district|Wahlkreis|Berlin-Mitte/i],
      ] as const) {
        await page.goto(address);
        // Only a page that has loaded everything can be free of other names
        await expect(page.getByText(shown).first()).toBeVisible();
        await expect(page.getByText(LOADING)).toHaveCount(0);
        const text = await textOf(page);
        expect(text).toContain("Leipzig");
        expect(text).not.toMatch(foreign);
      }
    });
  }

  test.describe("embedded form", () => {
    // Chromium asks before a public website may load something from localhost
    test.use({ allowedErrors: [/frame-ancestors|Framing/], permissions: ["local-network-access"] });

    test("opens only on the website from the settings", async ({ page }) => {
      const form = `<iframe src="${test.info().project.use.baseURL}${EMBED_PATH}"></iframe>`;
      await page.route(/^https:\/\/\w+\.example\//, (route) => route.fulfill({ contentType: "text/html", body: form }));
      const heading = page.frameLocator("iframe").getByText(ACTIONS.publicAction.title);

      await page.goto("https://allowed.example/");
      await expect(heading.first()).toBeVisible();

      await page.goto("https://other.example/");
      // Chromium's own page instead of the form: it refused to show it
      await expect.poll(() => page.frames()[1]?.url()).toBe("chrome-error://chromewebdata/");
      await expect(heading).toHaveCount(0);
    });
  });
});

test("only the embedded form may be framed", async ({ page }) => {
  for (const path of [EMBED_PATH, `/de${EMBED_PATH}`, `/en${EMBED_PATH}`]) {
    // Without redirects: the answer to the address itself counts, too
    const embed = (await page.request.get(path, { maxRedirects: 0 })).headers();
    expect(embed["content-security-policy"], path).toContain("frame-ancestors 'self'");
    expect(embed["content-security-policy"], path).not.toContain("allowed.example");
    expect(embed["x-frame-options"], path).toBeUndefined();
  }
  for (const path of ["/", "/de", "/en", "/login", "/de/login", "/en/login", "/de/manage/actions", "/api/districts"]) {
    const headers = (await page.request.get(path, { maxRedirects: 0 })).headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"], path).toBe("DENY");
  }
});
