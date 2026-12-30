/**
 * The page "Kreisverbände": a platform admin sets up a chapter, takes it live and archives
 * it, all in the browser. The golden masters of these pages are in settings.spec.ts,
 * because the list must not show the chapter from here.
 */
import type { Page } from "@playwright/test";
import { DEMO_SETTINGS } from "../prisma/demo-chapter";
import { LOCALES } from "../src/i18n/locales";
import { E2E_BASE_URL, E2E_PORT } from "./env";
import { expectGoldenPage } from "./golden";
import { loginLink, PLATFORM_ADMIN, PLATFORM_ADMIN_STATE, submitPassword } from "./login";
import { linkIn, MAILBOX_DOMAIN, nextMail } from "./mailbox";
import { db, expect, test } from "./test";

const HOSTNAME = `neustadt.localhost:${E2E_PORT}`;
const ALIAS = `old-neustadt.localhost:${E2E_PORT}`;
const URL_OF_CHAPTER = `http://${HOSTNAME}`;
const NAME = "B90/GRÜNE Neustadt";
const FIRST_ADMIN = { email: `first-admin${MAILBOX_DOMAIN}`, password: "first-admin-password" };

test.describe.configure({ mode: "serial" });
// Pages of a chapter that isn't live, and the answers of one that is closed
test.use({ allowedErrors: [/status of (404|410)/] });

const status = async (page: Page, url: string) => (await page.goto(url))?.status();

test.describe("as platform admin", () => {
  test.use({ storageState: PLATFORM_ADMIN_STATE });

  async function openList(page: Page) {
    await page.goto("/manage/actions");
    await page.getByRole("complementary").getByRole("link", { name: "Kreisverbände", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kreisverbände");
  }

  /** The button of the chapter, then the one in the dialog */
  async function confirm(page: Page, name: string) {
    await page.getByRole("button", { name: new RegExp(`^${name}: .*Neustadt`) }).click();
    await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
  }

  // The same button is on the page of a draft
  const goLive = (page: Page) => page.getByRole("main").getByRole("button", { name: "Live schalten", exact: true });

  /** The dialog says why it isn't possible yet, and offers nothing but to close it */
  async function expectObstacle(page: Page, name: string, chapter: string, text: string) {
    await page.getByRole("button", { name: new RegExp(`^${name}: .*${chapter}`) }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(text)).toBeVisible();
    await expect(dialog.getByRole("button", { name, exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Schließen" }).last().click();
    await expect(dialog).toHaveCount(0);
  }

  test.describe(() => {
    test.use({ allowedErrors: [/status of (400|404)/] });

    test("create a chapter, fill it in and take it live", async ({ page, browser }) => {
      await page.goto("/manage/platform");
      await page.getByRole("button", { name: "Neuer Kreisverband" }).click();
      await page.getByLabel("Voller Name").fill("BÜNDNIS 90/DIE GRÜNEN Neustadt");
      await page.getByLabel("Kurzname").fill(NAME);
      await page.getByLabel("Adresse der Seite").fill(`http://${HOSTNAME}/`);
      await page.getByRole("button", { name: "Erstellen" }).click();
      // An address is entered without the part before the name
      await expect(page.getByRole("main").getByRole("alert")).toContainText("Bitte gib nur die Adresse an");
      await page.getByLabel("Adresse der Seite").fill(HOSTNAME);
      await page.getByRole("button", { name: "Erstellen" }).click();
      await expect(page).toHaveURL(/\/de\/manage\/platform\/[0-9a-f-]{36}$/);

      // Nobody can open a draft
      const page2 = await page.context().newPage();
      await page2.goto("/manage/platform");
      await expectObstacle(page2, "Live schalten", "Neustadt", "Das fehlt noch, bevor der Kreisverband live gehen kann:");
      await page2.close();
      // The fields say themselves that they are empty, and the first one has the focus
      const error = page.getByText("Bitte fülle dieses Feld aus");
      await expect(error).toHaveCount(0);
      await goLive(page).click();
      await expect(error.first()).toBeVisible();
      await expect(page.getByLabel("Absendername")).toBeFocused();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      // A draft can be saved as it is
      await page.getByLabel("Absendername").fill("Wahlkampfteam");
      await page.getByRole("button", { name: "Entwurf speichern" }).click();
      await expect(page.getByText("Die Einstellungen sind gespeichert.")).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Absendername")).toHaveValue("Wahlkampfteam");
      const visitor = await browser.newPage();
      expect(await status(visitor, URL_OF_CHAPTER)).toBe(404);

      // The map comes with the city
      const { theme, defaultLanguage, districtType, showDistrictNumbers, mapLatitude: _lat, mapLongitude: _lon, mapZoom: _zoom, privacyPolicyDate, ...texts } = DEMO_SETTINGS;
      for (const [field, value] of Object.entries(texts)) {
        if (field !== "shortName" && field !== "fullName") await page.locator(`#${field}`).fill(value.replaceAll("Musterstadt", "Neustadt"));
      }
      await page.locator("#privacyPolicyDate").fill(privacyPolicyDate.toISOString().slice(0, 7));
      for (const [field, value] of Object.entries({ theme, defaultLanguage, districtType, showDistrictNumbers })) await page.locator(`#${field}`).selectOption(String(value));
      const save = page.getByRole("button", { name: "Entwurf speichern" });
      const districts = page.getByLabel("Nummern und Namen der Gebiete");
      await districts.fill("1 Zentrum\nHafen");
      await save.click();
      await expect(page.getByText("Bitte prüfe diese Zeile: „Hafen“.")).toBeVisible();
      await districts.fill("1 Zentrum\n2 Hafen");
      await page.locator("#geocodingCity").fill("Xqzvw");
      await save.click();
      await expect(page.getByText("Nicht gespeichert. Bitte prüfe: Stadt für die Suche nach Adressen")).toBeVisible();
      await page.locator("#geocodingCity").fill("Neustadt");
      await save.click();
      await expect(page.getByText("Gefunden: Neustadt")).toBeVisible();

      await expect(page.getByLabel("Hauptadresse")).toHaveValue(HOSTNAME);
      await page.getByLabel("Weitere Adressen").fill(ALIAS);
      // Saves everything first
      await goLive(page).click();
      await page.getByRole("dialog").getByRole("button", { name: "Live schalten", exact: true }).click();
      await expect(page.getByText(`${NAME} ist jetzt live.`)).toBeVisible();
      expect(await status(visitor, URL_OF_CHAPTER)).toBe(200);
      await expect(visitor.locator("html")).toHaveAttribute("data-theme", "emerald");
      await visitor.goto(`http://${ALIAS}/de/imprint`);
      await expect(visitor).toHaveURL(`${URL_OF_CHAPTER}/de/imprint`);
      await visitor.close();
    });
  });

  test("switch to it and invite its first admin", async ({ page }) => {
    await page.goto("/manage/actions");
    await page.getByRole("link", { name: "Meine Kreisverbände" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Berlin-Mitte" })).toContainText("Du bist gerade hier");
    await page.getByRole("link", { name: /^Wechseln: .*Neustadt/ }).click();
    // Every address has its own login
    await expect(page).toHaveURL(`${URL_OF_CHAPTER}/de/login`);
    const { id } = await db.chapter.findFirstOrThrow({ where: { shortName: NAME } });
    await page.goto(URL_OF_CHAPTER + (await loginLink(PLATFORM_ADMIN.email, undefined, id)));
    await submitPassword(page, PLATFORM_ADMIN.password);
    await expect(page).toHaveURL(`${URL_OF_CHAPTER}/de/manage/actions`);

    await page.getByRole("complementary").getByRole("link", { name: "Benutzer*innen" }).click();
    // Their access is not a membership, but the list says that they have it
    await expect(page.getByRole("row")).toHaveCount(2);
    await expect(page.getByRole("row").filter({ hasText: PLATFORM_ADMIN.email })).toBeVisible();
    await page.getByRole("button", { name: "Neue*r Benutzer*in" }).click();
    await page.getByLabel("Vorname").fill("Nia");
    await page.getByLabel("Nachname").fill("Neustadt");
    await page.getByLabel("E-Mail").fill(FIRST_ADMIN.email);
    await page.getByLabel("Rolle").selectOption("Admin");
    await page.getByRole("button", { name: "Erstellen und einladen" }).click();
    await expect(page.getByText("Nia Neustadt wurde angelegt. Die Einladung ist unterwegs.")).toBeVisible();
  });

  test("the first admin chooses a password and logs in", async ({ browser }) => {
    const mail = await nextMail(FIRST_ADMIN.email);
    expect(mail.replyTo).toBe("info@musterstadt.example");
    expect(mail.from).toContain("Wahlkampfteam Neustadt");
    const link = linkIn(mail, "/login/set-password");
    expect(new URL(link).origin).toBe(URL_OF_CHAPTER);

    const page = await browser.newPage({ locale: "en-GB" });
    await page.goto(link);
    await page.getByLabel(/^New password/).fill(FIRST_ADMIN.password);
    await page.getByLabel(/^Repeat/).fill(FIRST_ADMIN.password);
    await page.getByLabel(/^Yes, I agree/).check();
    await page.getByRole("button", { name: "Save and log in" }).click();
    await expect(page).toHaveURL(`${URL_OF_CHAPTER}/en/manage/actions`);
    // Its own admin manages the chapter, but not the platform
    const menu = page.getByRole("complementary");
    await expect(menu.getByRole("link", { name: "Teams" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Local chapters" })).toHaveCount(0);
    await page.goto(`${URL_OF_CHAPTER}/en/manage/platform`);
    await expect(page).toHaveURL(`${URL_OF_CHAPTER}/en/manage/actions`);
    await page.close();
  });

  test("a new main address is saved only after a warning", async ({ page }) => {
    const { id } = await db.chapter.findFirstOrThrow({ where: { shortName: NAME } });
    const addresses = () => db.chapterDomain.findMany({ where: { chapterId: id }, select: { hostname: true, isPrimary: true }, orderBy: { hostname: "asc" } });
    const before = await addresses();
    await page.goto(`/manage/platform/${id}`);
    const save = page.getByRole("button", { name: "Einstellungen speichern" });
    for (const [main, other] of [[ALIAS, HOSTNAME], [HOSTNAME, ALIAS]]) {
      await page.getByLabel("Hauptadresse").fill(main);
      await page.getByLabel("Weitere Adressen").fill(other);
      await save.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText(`Alle Links führen danach zu ${main}.`)).toBeVisible();
      await dialog.getByRole("button", { name: "Abbrechen" }).click();
      await save.click();
      const saved = page.waitForResponse((res) => res.request().method() === "PUT");
      await dialog.getByRole("button", { name: "Einstellungen speichern" }).click();
      expect((await saved).status()).toBe(200);
      expect((await addresses()).find(({ isPrimary }) => isPrimary)?.hostname).toBe(main);
      await expect(save).toBeEnabled();
    }
    expect(await addresses()).toEqual(before);
  });

  test("the own chapter can't be archived, nor one with coming actions", async ({ page }) => {
    await page.goto("/manage/platform");
    await expectObstacle(page, "Archivieren", "Berlin-Mitte", "Diesen Kreisverband kannst du nicht archivieren");
    await expectObstacle(page, "Archivieren", "Musterstadt", "Archivieren geht noch nicht: Es gibt noch 2 kommende Aktionen.");
  });

  test("archive the chapter and open it again", async ({ page, browser }) => {
    await openList(page);
    await confirm(page, "Archivieren");
    await expect(page.getByText(`${NAME} ist jetzt archiviert.`)).toBeVisible();

    const visitor = await browser.newPage({ baseURL: URL_OF_CHAPTER });
    for (const locale of LOCALES) await expectGoldenPage(visitor, `/${locale}`, "closed");
    for (const path of ["/de/login", "/de/manage/actions", "/de/signup"]) {
      await visitor.goto(path);
      await expect(visitor).toHaveURL(`${URL_OF_CHAPTER}/de/closed`);
    }
    expect(await status(visitor, "/api/actions?public=true")).toBe(410);
    await visitor.goto("/de/imprint");
    await expect(visitor).toHaveURL(`${URL_OF_CHAPTER}/de/imprint`);

    await confirm(page, "Wieder öffnen");
    await expect(page.getByText(`${NAME} ist jetzt live.`)).toBeVisible();
    expect(await status(visitor, "/de/login")).toBe(200);
    await expect(visitor).toHaveURL(`${URL_OF_CHAPTER}/de/login`);
    await visitor.close();
    // A chapter that is open has no page for a closed one
    expect(await status(page, `${E2E_BASE_URL}/de/closed`)).toBe(404);
    expect(await db.chapter.count({ where: { status: "LIVE" } })).toBe(3);
  });
});
