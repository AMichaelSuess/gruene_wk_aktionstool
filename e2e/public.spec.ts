/** Public pages: what volunteers see without an account. */
import { readFile } from "fs/promises";
import { test, expect, db } from "./test";
import { ACTIONS } from "./fixtures";
import { signupConfirmationEmail } from "../src/lib/email-templates";

/** Path and query of the unsubscribe link in a real confirmation email. */
function unsubscribeLinkFromEmail(cancelToken: string): string {
  const { html } = signupConfirmationEmail(
    "Abmelde",
    "abmelden@e2e.test",
    [
      {
        title: "Aktion",
        date: new Date(),
        startTime: "10:00",
        endTime: "12:00",
        address: "Markt 1",
        contactName: "Erna Kontakt",
        contactEmail: "kontakt@e2e.test",
        contactPhone: "030 1234567",
      },
    ],
    [cancelToken]
  );
  const href = html.match(/href="([^"]*token=[^"]*)"/)?.[1];
  if (!href) throw new Error("No unsubscribe link in the confirmation email");
  const url = new URL(href.replaceAll("&amp;", "&"));
  return url.pathname + url.search;
}

test.describe("Public pages", () => {
  test("home page, privacy policy, imprint and login load", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Aktionen", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: ACTIONS.publicAction.title })).toBeVisible();

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Datenschutz");

    await page.goto("/imprint");
    await expect(page.getByRole("heading", { name: "Impressum", level: 1 })).toBeVisible();

    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible();
  });

  test("internal area redirects to login without a session", async ({ page }) => {
    for (const path of ["/manage", "/manage/actions", "/manage/teams", "/manage/account"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/login");
    }
  });

  test("login with a wrong password shows an error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-Mail").fill("admin@gruene-mitte.de");
    await page.getByLabel("Passwort").fill("falsches-passwort");
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByText("E-Mail oder Passwort ist falsch.")).toBeVisible();
    await expect(page).toHaveURL("/login");
  });
});

test.describe("Signing up for an action", () => {
  test("select an action, fill in the form, signup saved", async ({ page }) => {
    const { id, title: title, description: description } = ACTIONS.publicAction;
    await page.goto("/");
    await expect(page.getByText(description.split("\n")[0])).toBeVisible();
    await page.getByRole("heading", { name: title }).click();
    await page.getByRole("button", { name: "Jetzt anmelden →" }).click();

    await expect(page).toHaveURL(`/signup?actions=${id}`);
    await expect(page.getByText(title)).toBeVisible();

    await page.getByLabel("Vorname").fill("Anna");
    await page.getByLabel("Nachname").fill("Anmeldung");
    await page.getByLabel("E-Mail").fill("anna@e2e.test");
    // The Signal field's hint also says "Telefonnummer"
    await page.getByRole("textbox", { name: /^Telefonnummer/ }).fill("0170 3333333");
    // Styled checkbox: the input is visually hidden, the visible box is a label
    await page.locator('label[for="datenschutz-page"]').first().click();
    await expect(page.locator("#datenschutz-page")).toBeChecked();
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();

    await expect(page.getByText("Anmeldung erfolgreich!")).toBeVisible();
    const signup = await db.signup.findFirst({ where: { actionId: id, email: "anna@e2e.test" } });
    expect(signup?.firstName).toBe("Anna");

    // Calendar entry for the action just signed up for
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "📆 In meinen Kalender eintragen" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^\d{4}-\d{2}-\d{2}-e2e-infostand-am-markt\.ics$/);
    const ics = (await readFile(await file.path())).toString("utf8");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain(`UID:${id}@`);
    expect(ics).toContain(`SUMMARY:${title}`);
    expect(ics).not.toContain("kontakt@e2e.test");

    const google = page.getByRole("link", { name: "Google Kalender" });
    await expect(google).toHaveAttribute("href", `/api/actions/${id}/calendar/google`);
    await expect(google).toHaveAttribute("target", "_blank");
  });

  test("full action: the success page says which signup did not work", async ({ page }) => {
    const { publicAction, fullAction } = ACTIONS;
    await page.goto(`/signup?actions=${publicAction.id},${fullAction.id}`);

    await page.getByLabel("Vorname").fill("Bernd");
    await page.getByLabel("Nachname").fill("Teilweise");
    await page.getByLabel("E-Mail").fill("bernd@e2e.test");
    await page.getByRole("textbox", { name: /^Telefonnummer/ }).fill("0170 5555555");
    await page.locator('label[for="datenschutz-page"]').first().click();
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();

    await expect(page.getByText("Anmeldung erfolgreich!")).toBeVisible();
    await expect(page.getByText(publicAction.title)).toBeVisible();
    // Only one calendar entry: for the action that worked
    await expect(page.getByRole("link", { name: "📆 In meinen Kalender eintragen" })).toHaveCount(1);
    const errors = page.getByRole("alert").filter({ hasText: "nicht anmelden" });
    await expect(errors).toContainText("Für diese Aktion konnten wir dich nicht anmelden:");
    await expect(errors).toContainText(`${fullAction.title}: Alle Plätze sind schon vergeben.`);
    expect(await db.signup.count({ where: { actionId: fullAction.id } })).toBe(1);
  });

  test("embed shows the form of the action", async ({ page }) => {
    const { id, title: title, description: description } = ACTIONS.publicAction;
    await page.goto(`/embed/actions/${id}`);
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByText(description.split("\n")[0])).toBeVisible();
    await expect(page.getByLabel("Vorname")).toBeVisible();
  });
});

test.describe("Shared actions", () => {
  test('"Link teilen": the link shows only the action and preselects it', async ({ page, context }) => {
    const { id, title: title } = ACTIONS.publicAction;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await page.getByRole("heading", { name: title }).click();
    await page.getByRole("button", { name: "Link teilen" }).click();
    await expect(page.getByText("Link kopiert", { exact: true })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link.endsWith(`/?actions=${id}`)).toBe(true);

    // The recipient opens the link in a new window
    const inbox = await context.newPage();
    await inbox.goto(link);
    await expect(inbox.getByRole("button", { name: "Mit dir geteilt" })).toHaveAttribute("aria-pressed", "true");
    await expect(inbox.getByRole("heading", { name: title })).toBeVisible();
    await expect(inbox.getByRole("heading", { name: ACTIONS.unsubscribeAction.title })).toBeHidden();
    await expect(inbox.getByText("1 Aktion ausgewählt")).toBeVisible();

    // Resetting shows all actions again, the selection stays
    await inbox.getByRole("button", { name: "Filter zurücksetzen" }).click();
    await expect(inbox.getByRole("heading", { name: ACTIONS.unsubscribeAction.title })).toBeVisible();
    await expect(inbox.getByRole("button", { name: "Mit dir geteilt" })).toBeHidden();
    await expect(inbox.getByText("1 Aktion ausgewählt")).toBeVisible();
  });

  test("link to an action that no longer takes place shows a notice", async ({ page }) => {
    await page.goto("/?actions=gibt-es-nicht");
    await expect(page.getByText("Die mit dir geteilte Aktion findet nicht mehr statt.")).toBeVisible();
    await page.getByRole("button", { name: "Alle Aktionen anzeigen" }).click();
    await expect(page.getByRole("heading", { name: ACTIONS.publicAction.title })).toBeVisible();
  });
});

test.describe("Actions cannot be loaded", () => {
  test.use({ allowedErrors: [/status of 429/] });

  /** The action list answers with 429 (too many requests) until `errors` is false. */
  async function listFails(page: import("@playwright/test").Page) {
    const state = { errors: true };
    await page.route(/\/api\/actions\?/, (route) =>
      state.errors
        ? route.fulfill({ status: 429, json: { error: "Too many requests, try again later", code: "rateLimited" } })
        : route.continue()
    );
    return state;
  }

  test('home page shows a notice instead of "keine Aktionen", "Nochmal versuchen" reloads', async ({ page }) => {
    const state = await listFails(page);
    await page.goto("/");
    await expect(page.getByText("Die Aktionen konnten nicht geladen werden.")).toBeVisible();
    await expect(page.getByText("Aktuell keine Aktionen geplant.")).toHaveCount(0);

    state.errors = false;
    await page.getByRole("button", { name: "Nochmal versuchen" }).click();
    await expect(page.getByRole("heading", { name: ACTIONS.publicAction.title })).toBeVisible();
  });

  test('signup page shows a notice instead of the form, "Nochmal versuchen" reloads', async ({ page }) => {
    const { id, title: title } = ACTIONS.publicAction;
    const state = await listFails(page);
    await page.goto(`/signup?actions=${id}`);
    await expect(page.getByText("Die Aktionen konnten nicht geladen werden.")).toBeVisible();
    await expect(page.getByLabel("Vorname")).toHaveCount(0);

    state.errors = false;
    await page.getByRole("button", { name: "Nochmal versuchen" }).click();
    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByLabel("Vorname")).toBeVisible();
  });
});

test.describe("Signup page with actions that no longer take place", () => {
  test("an action that no longer takes place is removed and mentioned, no raw ID", async ({ page }) => {
    const { id, title: title } = ACTIONS.publicAction;
    await page.goto(`/signup?actions=${id},gibt-es-nicht`);
    await expect(page.getByText("Du hast 1 Aktion ausgewählt:")).toBeVisible();
    await expect(page.getByText(title)).toBeVisible();
    await expect(
      page.getByText("Eine weitere ausgewählte Aktion findet nicht mehr statt und wurde entfernt.")
    ).toBeVisible();
    await expect(page.getByText("gibt-es-nicht")).toHaveCount(0);
    await expect(page.getByLabel("Vorname")).toBeVisible();
  });

  test("if none of the selected actions takes place anymore, there is no form", async ({ page }) => {
    await page.goto("/signup?actions=gibt-es-nicht");
    await expect(page.getByText("Die ausgewählte Aktion findet nicht mehr statt.")).toBeVisible();
    await expect(page.getByLabel("Vorname")).toHaveCount(0);
    await page.getByRole("button", { name: "Zur Aktionsübersicht" }).click();
    await expect(page).toHaveURL("/");
  });
});

test.describe("Unsubscribe and overview", () => {
  test("link from the email leads to the confirmation, unsubscribing deletes the signup", async ({ page }) => {
    const { title: title, signup: signup } = ACTIONS.unsubscribeAction;
    await page.goto(unsubscribeLinkFromEmail(signup.cancelToken));

    await expect(page.getByText("Von der Aktion abmelden?")).toBeVisible();
    await expect(page.getByText(title)).toBeVisible();

    await page.getByRole("button", { name: "Jetzt von der Aktion abmelden" }).click();
    await expect(page.getByText("Erfolgreich abgemeldet")).toBeVisible();
    expect(await db.signup.findUnique({ where: { cancelToken: signup.cancelToken } })).toBeNull();
  });

  test.describe(() => {
    // The page asks the API about the token, which answers 404
    test.use({ allowedErrors: [/status of 404/] });

    test("unknown unsubscribe link shows a notice", async ({ page }) => {
      await page.goto(unsubscribeLinkFromEmail("f".repeat(64)));
      await expect(page.getByText("Abmeldung nicht möglich")).toBeVisible();
    });
  });

  test("unsubscribe link without a token shows a notice", async ({ page }) => {
    await page.goto("/unsubscribe");
    await expect(page.getByText("Abmeldung nicht möglich")).toBeVisible();
  });

  test("request an overview of your own signups", async ({ page }) => {
    await page.goto("/my-signups?email=uebersicht%40e2e.test");
    await expect(page.getByText("Übersicht anfordern")).toBeVisible();
    await page.getByRole("button", { name: "E-Mail senden" }).click();
    await expect(page.getByText("E-Mail wird gesendet")).toBeVisible();
    // The mail was attempted (and, by design of the E2E setup, not delivered)
    const log = await db.emailLog.findFirst({ where: { recipientEmail: "uebersicht@e2e.test" } });
    expect(log?.status).toMatch(/^FAILED: /);
  });
});
