/** Internal area as an admin. */
import bcrypt from "bcryptjs";
import { test, expect, db } from "./test";
import { consentFields } from "../src/lib/consent";
import { ACTIONS } from "./fixtures";
import { card } from "./helpers";
import { login, loginLink } from "./login";

test.describe("Admin: Navigation", () => {
  test("menu also shows the administration", async ({ page }) => {
    await page.goto("/manage/actions");
    const menu = page.getByRole("complementary");
    for (const name of ["Aktionen", "Statistik", "Teams", "Benutzer*innen"]) {
      await expect(menu.getByRole("link", { name })).toBeVisible();
    }
    await expect(menu.locator('a[href="/manage/districts"]')).toBeVisible();
  });

  test("statistics load and can be exported", async ({ page }) => {
    await page.goto("/manage/statistics");
    await expect(page.getByRole("heading", { name: "Gesamtübersicht" })).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "Auswertung exportieren" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
  });
});

test.describe("Admin: administration", () => {
  test("create a user", async ({ page }) => {
    await page.goto("/manage/users");
    await page.getByRole("link", { name: /Neue/ }).click();
    await expect(page).toHaveURL("/manage/users/new");

    await page.getByLabel("Vorname").fill("Erik");
    await page.getByLabel("Nachname").fill("E2E");
    await page.getByLabel("E-Mail").fill("erik@e2e.test");
    await page.getByLabel("Rolle").selectOption("EXPERT");
    await page.getByRole("checkbox", { name: "Team Mitte" }).check();
    await page.getByRole("button", { name: "Erstellen und einladen" }).click();

    await expect(page).toHaveURL("/manage/users");
    await expect(page.getByRole("cell", { name: "Erik E2E" })).toBeVisible();
    // The mail server of the tests refuses every mail, so the page must say so
    await expect(page.getByText("die Einladung konnte nicht verschickt werden")).toBeVisible();
    const user = await db.user.findUniqueOrThrow({ where: { email: "erik@e2e.test" }, include: { passwordTokens: true } });
    expect(user).toMatchObject({ role: "EXPERT", mustChangePassword: true });
    expect(user.passwordTokens).toHaveLength(1);

    await page.goto(`/manage/users/${user.id}`);
    await page.getByRole("button", { name: "Einladung erneut schicken" }).click();
    await expect(page.getByText("Der Link konnte nicht verschickt werden.")).toBeVisible();
    expect(await db.emailLog.count({ where: { type: "PASSWORD_LINK", recipientEmail: "erik@e2e.test" } })).toBe(2);
  });

  test("change someone's address, then send a link for a new password", async ({ page }) => {
    const before = await db.user.create({
      data: { email: "reset@e2e.test", firstName: "Rita", lastName: "Reset", password: "unused", role: "EXPERT" },
    });
    const sendLink = page.getByRole("button", { name: "Link schicken", exact: true });
    await page.goto(`/manage/users/${before.id}`);
    await page.getByLabel("E-Mail").fill("reset-new@e2e.test");
    await expect(page.getByText("An die alte Adresse schicken wir einen Hinweis.")).toBeVisible();
    // The link would still go to the old address
    await expect(sendLink).toBeDisabled();
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(page).toHaveURL("/manage/users");

    await page.goto(`/manage/users/${before.id}`);
    await sendLink.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Hast du mit der Person gesprochen?")).toBeVisible();
    await expect(dialog.getByText("reset-new@e2e.test")).toBeVisible();
    await dialog.getByRole("button", { name: "Ja, Link schicken" }).click();
    await expect(page.getByText("Der Link konnte nicht verschickt werden.")).toBeVisible();

    const user = await db.user.findUniqueOrThrow({ where: { id: before.id }, include: { passwordTokens: true } });
    // The old password keeps working until the person has chosen a new one
    expect(user).toMatchObject({ password: "unused", mustChangePassword: false, sessionVersion: 1 });
    expect(user.passwordTokens).toHaveLength(1);
    const log = await db.emailLog.findMany({ where: { recipientEmail: { startsWith: "reset" } }, orderBy: { sentAt: "asc" } });
    expect(log.map((l) => [l.type, l.recipientEmail])).toEqual([
      ["ACCOUNT_NOTICE", "reset@e2e.test"],
      ["PASSWORD_LINK", "reset-new@e2e.test"],
    ]);
  });

  test("after an address change, only the new address can log in", async ({ page, browser }) => {
    const password = "moved-password-1";
    const user = await db.user.create({
      data: {
        email: "moved@e2e.test",
        firstName: "Mona",
        lastName: "Move",
        password: await bcrypt.hash(password, 4),
        role: "EXPERT",
        ...consentFields(),
      },
    });
    await page.goto(`/manage/users/${user.id}`);
    await page.getByLabel("E-Mail").fill("moved-new@e2e.test");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await expect(page).toHaveURL("/manage/users");

    // The person's own browser, not logged in
    const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const personPage = await other.newPage();
    await personPage.goto(await loginLink("moved@e2e.test"));
    // Nobody has the old address any more
    await expect(personPage.getByText("Für diese Adresse gibt es noch kein Konto")).toBeVisible();
    await personPage.goto("about:blank");
    await login(personPage, { email: "moved-new@e2e.test", password });
    await expect(personPage).toHaveURL("/manage/actions");
    await other.close();
  });

  test("a deactivated account can't be sent a link", async ({ page }) => {
    const user = await db.user.create({
      data: { email: "inactive@e2e.test", firstName: "Ina", lastName: "Aktiv", password: "unused", role: "EXPERT", active: false },
    });
    await page.goto(`/manage/users/${user.id}`);
    await expect(page.getByText("Das Konto ist deaktiviert. Aktiviere und speichere es zuerst.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Link schicken", exact: true })).toBeDisabled();
  });

  test("create a team and delete it again", async ({ page }) => {
    const name = "E2E Team";
    await page.goto("/manage/teams");
    await page.getByRole("button", { name: "Neues Team" }).click();
    await expect(page).toHaveURL("/manage/teams/new");

    await page.getByLabel("Teamname").fill(name);
    await page.getByRole("button", { name: "Erstellen" }).click();
    await expect(page).toHaveURL("/manage/teams");

    await card(page, name, "Löschen").getByRole("button", { name: "Löschen" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Team löschen" }).click();
    await expect(page.getByText(`„${name}“ wurde gelöscht.`)).toBeVisible();
    expect(await db.team.count({ where: { name } })).toBe(0);
  });

  test("rename a district", async ({ page }) => {
    await page.goto("/manage/districts");
    await page.locator('a[href^="/manage/districts/"]').first().click();
    await expect(page).toHaveURL(/\/manage\/districts\/[^/]+$/);
    const id = page.url().split("/").pop()!;

    await page.getByLabel("Name").fill("E2E Bezirk");
    await page.getByRole("button", { name: "Speichern" }).click();

    await expect(page).toHaveURL("/manage/districts");
    expect((await db.district.findUnique({ where: { id } }))?.name).toBe("E2E Bezirk");
  });

  test("delete an action permanently", async ({ page }) => {
    const { id, title: title } = ACTIONS.deleteAction;
    await page.goto("/manage/actions");
    await card(page, title).getByRole("button", { name: "Löschen" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Endgültig löschen" }).click();

    await expect(page.getByText(`„${title}“ wurde gelöscht.`)).toBeVisible();
    expect(await db.action.findUnique({ where: { id } })).toBeNull();
  });
});

test.describe("Admin: narrow screens", () => {
  // No internal content may be wider than its space: otherwise the page
  // scrolls sideways, or columns and buttons sit outside a box.
  // 320px = narrowest common phone, 900px = tablet with sidebar (where the
  // content is narrowest), 1280px = desktop. 320 instead of 375 leaves room, because fonts in real
  // browsers often run a little wider than in the test Chromium.
  test("no internal page is too wide", async ({ page }) => {
    const [action, team, user, volunteer, district] = await Promise.all([
      db.action.findFirstOrThrow(),
      db.team.findFirstOrThrow(),
      db.user.findFirstOrThrow({ where: { role: "EXPERT" } }),
      db.user.findFirstOrThrow({ where: { role: "VOLUNTEER" } }),
      db.district.findFirstOrThrow(),
    ]);
    const paths = [
      "/manage/actions",
      "/manage/actions/new",
      `/manage/actions/${action.id}`,
      `/manage/actions/${action.id}/signups`,
      "/manage/statistics",
      "/manage/users",
      "/manage/users/new",
      `/manage/users/${user.id}`,
      `/manage/users/${volunteer.id}`,
      "/manage/teams",
      "/manage/teams/new",
      `/manage/teams/${team.id}`,
      "/manage/districts",
      `/manage/districts/${district.id}`,
      "/manage/my-signups",
      "/manage/account",
    ];

    for (const width of [320, 900, 1280]) {
      await page.setViewportSize({ width: width, height: 800 });
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
        const result = await page.evaluate(() => {
          const main = document.querySelector("main")!;
          // Visible boxes with their own scroll area whose content doesn't fit.
          // Input fields always scroll long text, that is intended.
          const tooWide = [...main.querySelectorAll<HTMLElement>("*")]
            .filter((e) => !["INPUT", "TEXTAREA", "SELECT"].includes(e.tagName))
            .filter((e) => e.offsetParent !== null && getComputedStyle(e).overflowX !== "visible")
            .filter((e) => e.scrollWidth > e.clientWidth + 1)
            .map((e) => `${e.tagName.toLowerCase()}.${e.className}`);
          // On failure, names the elements that stick out of the content on the right
          const rand = main.getBoundingClientRect().left + main.clientWidth;
          const overflows = [...main.querySelectorAll<HTMLElement>("*")]
            .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().right > rand + 0.5)
            .map((e) => `${e.tagName.toLowerCase()} "${(e.textContent ?? "").trim().slice(0, 40)}"`)
            .slice(0, 5);
          return {
            page: document.documentElement.scrollWidth - window.innerWidth,
            content: main.scrollWidth - main.clientWidth,
            tooWide,
            overflows,
          };
        });
        expect(result, `${path} at ${width}px`).toEqual({ page: 0, content: 0, tooWide: [], overflows: [] });
      }
    }
  });
});
