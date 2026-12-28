/** Internal area as an expert (member of "Team Mitte"). */
import ExcelJS from "exceljs";
import { test, expect, db } from "./test";
import { ACTIONS } from "./fixtures";
import { card, dateInDays } from "./helpers";

test.use({ storageState: "e2e/.auth/expert.json" });

test.describe("Expert: navigation and permissions", () => {
  test("menu shows only the sections for experts", async ({ page }) => {
    await page.goto("/manage");
    await expect(page).toHaveURL("/de/manage/actions");

    const menu = page.getByRole("complementary");
    await expect(menu.getByRole("link", { name: "Aktionen" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Statistik" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Benutzer*innen" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Teams" })).toHaveCount(0);
  });

  test("admin pages redirect to the action list", async ({ page }) => {
    for (const path of ["/manage/teams", "/manage/teams/new", "/manage/districts", "/manage/users/new"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/de/manage/actions");
    }
  });

  test("statistics, users and account load", async ({ page }) => {
    await page.goto("/manage/statistics");
    await expect(page.getByRole("heading", { name: "Statistik deiner Teams" })).toBeVisible();

    await page.goto("/manage/users");
    await expect(page.getByRole("heading", { name: "Benutzer*innen", level: 1 })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Expert Testperson" })).toBeVisible();

    await page.goto("/manage/account");
    await expect(page.getByRole("heading", { name: "Mein Konto" })).toBeVisible();
  });
});

test.describe("Expert: actions", () => {
  test("create an action", async ({ page }) => {
    const title = "E2E Neue Aktion von Expert";
    await page.goto("/manage/actions");
    await page.getByRole("button", { name: "Neue Aktion" }).click();
    await expect(page).toHaveURL("/de/manage/actions/new");

    await page.getByLabel("Titel").fill(title);
    await page.getByLabel("Datum").fill(dateInDays(20));
    await page.getByLabel("Startzeit").fill("14:00");
    await page.getByLabel("Endzeit").fill("16:00");
    await page.getByLabel("Adresse").fill("Alexanderplatz 1");
    // District (label depends on NEXT_PUBLIC_DISTRICT_LABEL) and "Art der Aktion"
    await page.getByRole("combobox").nth(0).selectOption({ index: 1 });
    await page.getByLabel("Art der Aktion").selectOption({ index: 1 });
    await page.getByLabel("Name", { exact: true }).fill("Erna Kontakt");
    await page.getByLabel("E-Mail", { exact: true }).fill("contact@e2e.test");
    await page.getByLabel("Telefon", { exact: true }).fill("030 1234567");
    await page.getByRole("button", { name: "Aktion erstellen" }).click();

    await expect(page).toHaveURL("/de/manage/actions");
    await expect(card(page, title)).toBeVisible();
    expect(await db.action.count({ where: { title: title } })).toBe(1);
  });

  test("an address that is not found: the action is saved, a notice says so", async ({ page }) => {
    const { id } = ACTIONS.editAction;
    const { address, latitude, longitude } = await db.action.findUniqueOrThrow({ where: { id } });
    await page.goto(`/manage/actions/${id}`);
    await page.getByLabel("Adresse").fill("Xqzvw-Gasse 99999");
    await page.getByRole("button", { name: "Änderungen speichern" }).click();

    await expect(page).toHaveURL("/de/manage/actions");
    await expect(page.getByText("ist gespeichert, erscheint aber nicht auf der Karte.")).toBeVisible();
    await expect(page.getByText("Die Adresse „Xqzvw-Gasse 99999“ wurde nicht gefunden.")).toBeVisible();
    expect(await db.action.findUnique({ where: { id } })).toMatchObject({ latitude: null, longitude: null });
    await db.action.update({ where: { id }, data: { address, latitude, longitude, status: "ACTIVE" } });
  });

  test("Excel import lists the actions whose address was not found", async ({ page }) => {
    const title = "E2E Import ohne Kartenpunkt";
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Aktionen");
    sheet.addRow([
      "Titel", "Datum", "Startzeit", "Endzeit", "Adresse", "Wahlkreis", "Kategorie",
      "Ansprechperson Name", "Ansprechperson E-Mail", "Ansprechperson Telefon",
    ]);
    const date = dateInDays(22).split("-").reverse().join(".");
    sheet.addRow([title, date, "10:00", "12:00", "Xqzvw-Gasse 99999", "alle", "Infostand", "Erna Kontakt", "contact@e2e.test", "030 1234567"]);

    await page.goto("/manage/actions/new");
    await page.getByRole("button", { name: "Excel-Import" }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "import.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(await book.xlsx.writeBuffer()),
    });
    await page.getByRole("button", { name: "1 Aktion importieren" }).click();

    await expect(page.getByRole("heading", { name: "Import abgeschlossen" })).toBeVisible();
    await expect(page.getByText("Xqzvw-Gasse 99999")).toBeVisible();
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 700 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    }
    const action = await db.action.findFirstOrThrow({ where: { title } });
    await page.getByRole("link", { name: `${title} bearbeiten` }).click();
    await expect(page).toHaveURL(`/de/manage/actions/${action.id}`);
    await db.action.delete({ where: { id: action.id } });
  });

  test("action for all districts appears under every district filter", async ({ page }) => {
    const title = "E2E Zentrale Wahlparty";
    await page.goto("/manage/actions/new");
    await page.getByLabel("Titel").fill(title);
    await page.getByLabel("Datum").fill(dateInDays(21));
    await page.getByLabel("Startzeit").fill("18:00");
    await page.getByLabel("Endzeit").fill("23:00");
    await page.getByLabel("Adresse").fill("Alexanderplatz 1");
    // Last option of the district select: "Alle Wahlkreise" / "Alle Stadtbezirke"
    await page.getByRole("combobox").nth(0).selectOption("all");
    await page.getByLabel("Art der Aktion").selectOption("OTHER");
    await page.getByLabel("Name", { exact: true }).fill("Erna Kontakt");
    await page.getByLabel("E-Mail", { exact: true }).fill("contact@e2e.test");
    await page.getByLabel("Telefon", { exact: true }).fill("030 1234567");
    await page.getByRole("button", { name: "Aktion erstellen" }).click();

    await expect(page).toHaveURL("/de/manage/actions");
    const action = await db.action.findFirstOrThrow({ where: { title: title } });
    expect(action.districtId).toBeNull();

    // Edit form shows the choice again
    await page.goto(`/manage/actions/${action.id}`);
    await expect(page.getByRole("combobox").nth(0)).toHaveValue("all");

    // Public list filtered to a district without the fixture actions: only the party remains
    const otherDistrict = await db.district.findFirstOrThrow({ orderBy: { number: "desc" } });
    await page.goto(`/?district=${otherDistrict.number}`);
    const party = page.getByRole("heading", { name: title, exact: true });
    await expect(party).toBeVisible();
    await expect(page.getByText(/^Alle /).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: ACTIONS.publicAction.title, exact: true })).toHaveCount(0);
  });

  test("share a link to an action", async ({ page, context }) => {
    const { id, title: title } = ACTIONS.publicAction;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/manage/actions");
    await card(page, title).getByRole("button", { name: "Link teilen" }).click();
    await expect(page.getByText("Link kopiert", { exact: true })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link.endsWith(`/?actions=${id}`)).toBe(true);
  });

  test("edit an action", async ({ page }) => {
    const { id, title: title } = ACTIONS.editAction;
    const newTitle = `${title} (geändert)`;
    const { description, status } = await db.action.findUniqueOrThrow({ where: { id } });
    await page.goto("/manage/actions");
    await card(page, title).getByRole("button", { name: "Bearbeiten" }).click();
    await expect(page).toHaveURL(`/de/manage/actions/${id}`);

    await page.getByLabel("Titel").fill(newTitle);
    await page.getByLabel("Beschreibung").fill("Erst Flyer abholen,\ndann verteilen.");
    await page.getByRole("button", { name: "Änderungen speichern" }).click();

    await expect(page).toHaveURL("/de/manage/actions");
    await expect(card(page, newTitle)).toBeVisible();
    const action = await db.action.findUnique({ where: { id } });
    expect(action?.description).toBe("Erst Flyer abholen,\ndann verteilen.");
    // Other specs look for the action by its title
    await db.action.update({ where: { id }, data: { title, description, status } });
  });

  test("view signups and delete one", async ({ page }) => {
    const { id, title: title, signup: signup } = ACTIONS.deleteSignup;
    await page.goto("/manage/actions");
    await card(page, title).getByRole("button", { name: "Anmeldungen" }).click();
    await expect(page).toHaveURL(`/de/manage/actions/${id}/signups`);

    const row = page.getByRole("row").filter({ hasText: signup.lastName });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Löschen" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Anmeldung löschen" }).click();

    await expect(page.getByText("Die Anmeldung wurde gelöscht.")).toBeVisible();
    expect(await db.signup.count({ where: { actionId: id } })).toBe(0);
  });

  test("cancel an action", async ({ page }) => {
    const { id, title: title } = ACTIONS.cancelAction;
    await page.goto("/manage/actions");
    await card(page, title).getByRole("button", { name: "Absagen" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Absagen" }).click();

    await expect(page.getByText("Die Aktion wurde abgesagt.")).toBeVisible();
    expect((await db.action.findUnique({ where: { id } }))?.status).toBe("CANCELLED");
  });

  test("download the Excel template for the import", async ({ page }) => {
    await page.goto("/manage/actions/new");
    await page.getByRole("button", { name: "Excel-Import" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: /Vorlage herunterladen/ }).click();
    expect((await download).suggestedFilename()).toBe("aktionen-vorlage.xlsx");
  });

  test("export actions as Excel", async ({ page }) => {
    await page.goto("/manage/actions");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Excel exportieren" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
  });
});
