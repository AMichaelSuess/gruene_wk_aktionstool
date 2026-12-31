/**
 * The settings of the chapter: the pages for platform admins, and the same
 * running build as another chapter, only with other settings.
 *
 * Runs after the specs with one chapter and creates its own account: the user list and
 * the statistics in the golden masters must not count it. The specs with several chapters
 * run later and use its login.
 */
import type { Browser, Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import { BERLIN_MITTE_ENV, LEIPZIG_ENV } from "../src/__tests__/chapter-fixtures";
import { LOCALES } from "../src/i18n/locales";
import { FIRST_CHAPTER_ID, readChapterVariables, type Env } from "../src/lib/chapter-import";
import { CONSENT_VERSIONS, consentFields } from "../src/lib/consent";
import { DEMO_CHAPTER_ID } from "../prisma/demo-chapter";
import { e2eEnv } from "./env";
import { ACTIONS } from "./fixtures";
import { expectGoldenPage } from "./golden";
import { LOADING, expectFitsEveryWidth, textOf } from "./helpers";
import { login, PLATFORM_ADMIN, PLATFORM_ADMIN_STATE } from "./login";
import { as } from "./people";
import { db, expect, test } from "./test";

const PLATFORM_PAGES = [
  ["platform-chapters", "/manage/platform"],
  ["platform-chapter-new", "/manage/platform/new"],
  ["platform-chapter", `/manage/platform/${DEMO_CHAPTER_ID}`],
  ["my-chapters", "/manage/my-chapters"],
  ...["basics", "actions", "forms", "content", "feedback"].map((section) => [`showcase-${section}`, `/manage/platform/showcase?section=${section}`]),
];
const STATE = PLATFORM_ADMIN_STATE;
const EMBED_PATH = `/embed/actions/${ACTIONS.publicAction.id}`;

/** The districts, as the settings page sends them */
const readDistricts = () => db.district.findMany({ where: { chapterId: FIRST_CHAPTER_ID }, select: { number: true, name: true }, orderBy: { number: "asc" } });

/** Changes the settings the way the page does, so the running server uses them at once */
async function applySettings(page: Page, env: Env, extra: Record<string, unknown> = {}) {
  const read = readChapterVariables(env);
  if (!read.ok) throw new Error(read.problems.join("\n"));
  const districts = await readDistricts();
  const mainAddress = new URL(e2eEnv.NEXTAUTH_URL).host;
  const privacyPolicyDate = read.settings.privacyPolicyDate?.toISOString().slice(0, 7) ?? null;
  const res = await page.request.put(`/api/platform/chapters/${FIRST_CHAPTER_ID}/settings`, {
    data: { ...read.settings, privacyPolicyDate, districts, mainAddress, otherAddresses: [], ...extra },
    headers: { Origin: new URL(test.info().project.use.baseURL!).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
}

async function asPlatformAdmin(browser: Browser, run: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ storageState: STATE, baseURL: test.info().project.use.baseURL });
  await run(await context.newPage());
  await context.close();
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
    await page.goto("/manage/platform");
    await expect(page).toHaveURL("/de/manage/actions");
    await expect(page.getByRole("complementary").getByRole("link", { name: "Teams" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Kreisverbände" })).toHaveCount(0);
    expect((await page.request.get("/api/platform/chapters")).status()).toBe(403);
  });
});

test.describe("experts", () => {
  test.use({ storageState: "e2e/.auth/expert.json" });

  test("see who is a platform admin", async ({ page }) => {
    await page.goto("/manage/users");
    await expect(page.getByRole("row").filter({ hasText: PLATFORM_ADMIN.email })).toContainText("Plattform-Admin");
  });
});

test.describe("settings page", () => {
  test.use({ storageState: STATE });

  for (const [name, path] of PLATFORM_PAGES) {
    test(name, async ({ page }) => {
      for (const locale of LOCALES) await expectGoldenPage(page, `/${locale}${path}`, name);
    });
  }

  test("the person is called platform admin everywhere", async ({ page }) => {
    const { id } = await db.user.findUniqueOrThrow({ where: { email: PLATFORM_ADMIN.email } });
    await page.goto("/manage/account");
    await expect(page.getByRole("complementary").getByText("Angemeldet als Plattform-Admin")).toBeVisible();
    await expect(page.getByRole("main").getByText("Rolle: Plattform-Admin")).toBeVisible();
    await page.goto("/manage/users");
    // Nobody changes them here
    await page.getByLabel("Rolle").selectOption("Plattform-Admin");
    const row = page.getByRole("row").filter({ hasText: PLATFORM_ADMIN.email });
    await expect(row).toContainText("Hier nicht änderbar");
    await expect(row.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("row")).toHaveCount(2);
    expect((await page.request.get(`/api/users/${id}`)).status()).toBe(404);
  });

  for (const locale of LOCALES) {
    test(`fits every width (${locale})`, async ({ page }) => {
      // The user list, too: it shows the platform admins
      const paths = ["/manage/users", "/manage/account", ...PLATFORM_PAGES.map(([, path]) => path)];
      await expectFitsEveryWidth(page, paths.map((path) => `/${locale}${path}`));
    });
  }

  test("the showcase switches the theme for this tab only, until the person leaves", async ({ page }) => {
    const theme = page.locator("html");
    await page.goto("/manage/platform/showcase");
    await expect(theme).toHaveAttribute("data-theme", "brutalist");
    await page.getByRole("button", { name: "Theme Brutalist" }).click();
    await page.getByRole("group", { name: "Themes" }).getByRole("button", { name: "Emerald" }).click();
    await expect(theme).toHaveAttribute("data-theme", "emerald");
    // The logo in the header follows, it is no CSS
    await expect(page.getByRole("banner").getByRole("img")).toHaveCount(0);
    await page.getByRole("link", { name: "Forms" }).click();
    await expect(page).toHaveURL("/de/manage/platform/showcase?section=forms");
    await expect(theme).toHaveAttribute("data-theme", "emerald");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Bitte fülle dieses Feld aus")).toBeVisible();
    await page.getByRole("complementary").getByRole("link", { name: "Statistik" }).click();
    await expect(page).toHaveURL("/de/manage/statistics");
    await expect(theme).toHaveAttribute("data-theme", "brutalist");
    expect((await db.chapter.findUniqueOrThrow({ where: { id: FIRST_CHAPTER_ID } })).theme).not.toBe("emerald");
  });

  test("a change shows at once and leaves the other settings alone", async ({ page }) => {
    const where = { id: FIRST_CHAPTER_ID };
    const before = await db.chapter.findUniqueOrThrow({ where });
    const districts = await readDistricts();
    await page.goto("/manage/actions");
    await page.getByRole("complementary").getByRole("link", { name: "Kreisverbände", exact: true }).click();
    await page.getByRole("link", { name: /^Verwalten: .*Berlin-Mitte/ }).click();
    await page.getByLabel("Voller Name").fill("Grüne Teststadt");
    await expect(page.getByText("Dieser Name steht auch in der Einwilligung für Konten.")).toBeVisible();
    await page.getByRole("textbox", { name: "Nummern und Namen der Gebiete" }).fill(districts.map(({ number, name }, i) => `${number} ${i ? name : "E2E-Bezirk"}`).join("\n"));
    await page.getByRole("button", { name: "Einstellungen speichern" }).click();
    await expect(page.getByText("Die Einstellungen sind gespeichert.")).toBeVisible();
    expect(await readDistricts()).toEqual(districts.map((district, i) => (i ? district : { ...district, name: "E2E-Bezirk" })));

    const after = await db.chapter.findUniqueOrThrow({ where });
    expect(after).toEqual({ ...before, fullName: "Grüne Teststadt", updatedAt: after.updatedAt });
    await page.goto("/");
    await expect(page.getByRole("banner")).toContainText("Grüne Teststadt");
  });

  test.describe("with a mistake", () => {
    test.use({ allowedErrors: [/status of 400/] });

    test("names the field and saves nothing", async ({ page }) => {
      await page.goto(`/manage/platform/${FIRST_CHAPTER_ID}`);
      const where = { id: FIRST_CHAPTER_ID };
      const before = await db.chapter.findUniqueOrThrow({ where });
      await page.getByLabel("Link zum Impressum").fill("javascript:alert(1)");
      await page.getByRole("button", { name: "Einstellungen speichern" }).click();
      await expect(page.getByText("Nicht gespeichert. Bitte prüfe: Link zum Impressum")).toBeVisible();
      expect(await db.chapter.findUniqueOrThrow({ where })).toEqual(before);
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

  test("default language from the settings page", async ({ browser, page }) => {
    await asPlatformAdmin(browser, async (admin) => {
      await admin.goto(`/en/manage/platform/${FIRST_CHAPTER_ID}`);
      await admin.getByLabel("Default language").selectOption("English");
      await admin.getByRole("button", { name: "Save settings" }).click();
      await expect(admin.getByText("The settings are saved.")).toBeVisible();
    });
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
        // Whoever runs the platform is another organization, and named as such in the policy
        const text = (await textOf(page)).replace(e2eEnv.OPERATOR_NAME, "");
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
