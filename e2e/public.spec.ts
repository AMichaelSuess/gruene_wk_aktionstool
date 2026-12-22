/** Public pages: what volunteers see without an account. */
import { readFile } from "fs/promises";
import { test, expect, db } from "./test";
import { AKTIONEN } from "./fixtures";
import { anmeldebestaetigungEmail } from "../src/lib/email-templates";

/** Path and query of the unsubscribe link in a real confirmation email. */
function abmeldeLinkAusEmail(cancelToken: string): string {
  const { html } = anmeldebestaetigungEmail(
    "Abmelde",
    "abmelden@e2e.test",
    [
      {
        titel: "Aktion",
        datum: new Date(),
        startzeit: "10:00",
        endzeit: "12:00",
        adresse: "Markt 1",
        ansprechpersonName: "Erna Kontakt",
        ansprechpersonEmail: "kontakt@e2e.test",
        ansprechpersonTelefon: "030 1234567",
      },
    ],
    [cancelToken]
  );
  const href = html.match(/href="([^"]*token=[^"]*)"/)?.[1];
  if (!href) throw new Error("Kein Abmelde-Link in der Bestätigungsmail");
  const url = new URL(href.replaceAll("&amp;", "&"));
  return url.pathname + url.search;
}

test.describe("Öffentliche Seiten", () => {
  test("Startseite, Datenschutz, Impressum und Login laden", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Aktionen", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: AKTIONEN.oeffentlich.title })).toBeVisible();

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Datenschutz");

    await page.goto("/imprint");
    await expect(page.getByRole("heading", { name: "Impressum", level: 1 })).toBeVisible();

    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible();
  });

  test("Interner Bereich leitet ohne Login zum Login", async ({ page }) => {
    for (const pfad of ["/manage", "/manage/actions", "/manage/teams", "/manage/account"]) {
      await page.goto(pfad);
      await expect(page).toHaveURL("/login");
    }
  });

  test("Login mit falschem Passwort zeigt einen Fehler", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-Mail").fill("admin@gruene-mitte.de");
    await page.getByLabel("Passwort").fill("falsches-passwort");
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByText("E-Mail oder Passwort ist falsch.")).toBeVisible();
    await expect(page).toHaveURL("/login");
  });
});

test.describe("Anmeldung zu einer Aktion", () => {
  test("Aktion auswählen, Formular ausfüllen, Anmeldung gespeichert", async ({ page }) => {
    const { id, title: titel, description: beschreibung } = AKTIONEN.oeffentlich;
    await page.goto("/");
    await expect(page.getByText(beschreibung.split("\n")[0])).toBeVisible();
    await page.getByRole("heading", { name: titel }).click();
    await page.getByRole("button", { name: "Jetzt anmelden →" }).click();

    await expect(page).toHaveURL(`/signup?actions=${id}`);
    await expect(page.getByText(titel)).toBeVisible();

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
    const anmeldung = await db.signup.findFirst({ where: { actionId: id, email: "anna@e2e.test" } });
    expect(anmeldung?.firstName).toBe("Anna");

    // Calendar entry for the action just signed up for
    const download = page.waitForEvent("download");
    await page.getByRole("link", { name: "📆 In meinen Kalender eintragen" }).click();
    const datei = await download;
    expect(datei.suggestedFilename()).toMatch(/^\d{4}-\d{2}-\d{2}-e2e-infostand-am-markt\.ics$/);
    const ics = (await readFile(await datei.path())).toString("utf8");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain(`UID:${id}@`);
    expect(ics).toContain(`SUMMARY:${titel}`);
    expect(ics).not.toContain("kontakt@e2e.test");

    const google = page.getByRole("link", { name: "Google Kalender" });
    await expect(google).toHaveAttribute("href", `/api/actions/${id}/calendar/google`);
    await expect(google).toHaveAttribute("target", "_blank");
  });

  test("Volle Aktion: die Erfolgsseite sagt, wofür die Anmeldung nicht geklappt hat", async ({ page }) => {
    const { oeffentlich, voll } = AKTIONEN;
    await page.goto(`/signup?actions=${oeffentlich.id},${voll.id}`);

    await page.getByLabel("Vorname").fill("Bernd");
    await page.getByLabel("Nachname").fill("Teilweise");
    await page.getByLabel("E-Mail").fill("bernd@e2e.test");
    await page.getByRole("textbox", { name: /^Telefonnummer/ }).fill("0170 5555555");
    await page.locator('label[for="datenschutz-page"]').first().click();
    await page.getByRole("button", { name: "Jetzt anmelden" }).click();

    await expect(page.getByText("Anmeldung erfolgreich!")).toBeVisible();
    await expect(page.getByText(oeffentlich.title)).toBeVisible();
    // Only one calendar entry: for the action that worked
    await expect(page.getByRole("link", { name: "📆 In meinen Kalender eintragen" })).toHaveCount(1);
    const fehler = page.getByRole("alert").filter({ hasText: "nicht anmelden" });
    await expect(fehler).toContainText("Für diese Aktion konnten wir dich nicht anmelden:");
    await expect(fehler).toContainText(`${voll.title}: Alle Plätze sind schon vergeben.`);
    expect(await db.signup.count({ where: { actionId: voll.id } })).toBe(1);
  });

  test("Einbettung zeigt das Formular der Aktion", async ({ page }) => {
    const { id, title: titel, description: beschreibung } = AKTIONEN.oeffentlich;
    await page.goto(`/embed/actions/${id}`);
    await expect(page.getByText(titel)).toBeVisible();
    await expect(page.getByText(beschreibung.split("\n")[0])).toBeVisible();
    await expect(page.getByLabel("Vorname")).toBeVisible();
  });
});

test.describe("Geteilte Aktionen", () => {
  test("Link teilen: der Link zeigt nur die Aktion und wählt sie vor", async ({ page, context }) => {
    const { id, title: titel } = AKTIONEN.oeffentlich;
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await page.getByRole("heading", { name: titel }).click();
    await page.getByRole("button", { name: "Link teilen" }).click();
    await expect(page.getByText("Link kopiert", { exact: true })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link.endsWith(`/?actions=${id}`)).toBe(true);

    // Die empfangende Person öffnet den Link in einem neuen Fenster
    const empfang = await context.newPage();
    await empfang.goto(link);
    await expect(empfang.getByRole("button", { name: "Mit dir geteilt" })).toHaveAttribute("aria-pressed", "true");
    await expect(empfang.getByRole("heading", { name: titel })).toBeVisible();
    await expect(empfang.getByRole("heading", { name: AKTIONEN.abmelden.title })).toBeHidden();
    await expect(empfang.getByText("1 Aktion ausgewählt")).toBeVisible();

    // Zurücksetzen zeigt wieder alle Aktionen, die Auswahl bleibt
    await empfang.getByRole("button", { name: "Filter zurücksetzen" }).click();
    await expect(empfang.getByRole("heading", { name: AKTIONEN.abmelden.title })).toBeVisible();
    await expect(empfang.getByRole("button", { name: "Mit dir geteilt" })).toBeHidden();
    await expect(empfang.getByText("1 Aktion ausgewählt")).toBeVisible();
  });

  test("Link auf eine Aktion, die nicht mehr stattfindet, zeigt einen Hinweis", async ({ page }) => {
    await page.goto("/?actions=gibt-es-nicht");
    await expect(page.getByText("Die mit dir geteilte Aktion findet nicht mehr statt.")).toBeVisible();
    await page.getByRole("button", { name: "Alle Aktionen anzeigen" }).click();
    await expect(page.getByRole("heading", { name: AKTIONEN.oeffentlich.title })).toBeVisible();
  });
});

test.describe("Aktionen lassen sich nicht laden", () => {
  test.use({ erlaubteFehler: [/status of 429/] });

  /** Die Aktionsliste antwortet mit 429 (zu viele Anfragen), bis `fehler` false ist. */
  async function listeSchlaegtFehl(page: import("@playwright/test").Page) {
    const zustand = { fehler: true };
    await page.route(/\/api\/actions\?/, (route) =>
      zustand.fehler
        ? route.fulfill({ status: 429, json: { error: "Zu viele Anfragen." } })
        : route.continue()
    );
    return zustand;
  }

  test("Startseite zeigt einen Hinweis statt \"keine Aktionen\", Nochmal versuchen lädt", async ({ page }) => {
    const zustand = await listeSchlaegtFehl(page);
    await page.goto("/");
    await expect(page.getByText("Die Aktionen konnten nicht geladen werden.")).toBeVisible();
    await expect(page.getByText("Aktuell keine Aktionen geplant.")).toHaveCount(0);

    zustand.fehler = false;
    await page.getByRole("button", { name: "Nochmal versuchen" }).click();
    await expect(page.getByRole("heading", { name: AKTIONEN.oeffentlich.title })).toBeVisible();
  });

  test("Anmeldeseite zeigt einen Hinweis statt des Formulars, Nochmal versuchen lädt", async ({ page }) => {
    const { id, title: titel } = AKTIONEN.oeffentlich;
    const zustand = await listeSchlaegtFehl(page);
    await page.goto(`/signup?actions=${id}`);
    await expect(page.getByText("Die Aktionen konnten nicht geladen werden.")).toBeVisible();
    await expect(page.getByLabel("Vorname")).toHaveCount(0);

    zustand.fehler = false;
    await page.getByRole("button", { name: "Nochmal versuchen" }).click();
    await expect(page.getByText(titel)).toBeVisible();
    await expect(page.getByLabel("Vorname")).toBeVisible();
  });
});

test.describe("Anmeldeseite mit Aktionen, die nicht mehr stattfinden", () => {
  test("eine entfallene Aktion wird entfernt und erwähnt, keine rohe ID", async ({ page }) => {
    const { id, title: titel } = AKTIONEN.oeffentlich;
    await page.goto(`/signup?actions=${id},gibt-es-nicht`);
    await expect(page.getByText("Du hast 1 Aktion ausgewählt:")).toBeVisible();
    await expect(page.getByText(titel)).toBeVisible();
    await expect(
      page.getByText("Eine weitere ausgewählte Aktion findet nicht mehr statt und wurde entfernt.")
    ).toBeVisible();
    await expect(page.getByText("gibt-es-nicht")).toHaveCount(0);
    await expect(page.getByLabel("Vorname")).toBeVisible();
  });

  test("findet keine ausgewählte Aktion mehr statt, gibt es kein Formular", async ({ page }) => {
    await page.goto("/signup?actions=gibt-es-nicht");
    await expect(page.getByText("Die ausgewählte Aktion findet nicht mehr statt.")).toBeVisible();
    await expect(page.getByLabel("Vorname")).toHaveCount(0);
    await page.getByRole("button", { name: "Zur Aktionsübersicht" }).click();
    await expect(page).toHaveURL("/");
  });
});

test.describe("Abmeldung und Übersicht", () => {
  test("Link aus der E-Mail führt zur Bestätigung, Abmelden löscht die Anmeldung", async ({ page }) => {
    const { title: titel, signup: anmeldung } = AKTIONEN.abmelden;
    await page.goto(abmeldeLinkAusEmail(anmeldung.cancelToken));

    await expect(page.getByText("Von der Aktion abmelden?")).toBeVisible();
    await expect(page.getByText(titel)).toBeVisible();

    await page.getByRole("button", { name: "Jetzt von der Aktion abmelden" }).click();
    await expect(page.getByText("Erfolgreich abgemeldet")).toBeVisible();
    expect(await db.signup.findUnique({ where: { cancelToken: anmeldung.cancelToken } })).toBeNull();
  });

  test.describe(() => {
    // The page asks the API about the token, which answers 404
    test.use({ erlaubteFehler: [/status of 404/] });

    test("Unbekannter Abmelde-Link zeigt einen Hinweis", async ({ page }) => {
      await page.goto(abmeldeLinkAusEmail("f".repeat(64)));
      await expect(page.getByText("Abmeldung nicht möglich")).toBeVisible();
    });
  });

  test("Abmelde-Link ohne Token zeigt einen Hinweis", async ({ page }) => {
    await page.goto("/unsubscribe");
    await expect(page.getByText("Abmeldung nicht möglich")).toBeVisible();
  });

  test("Übersicht der eigenen Anmeldungen anfordern", async ({ page }) => {
    await page.goto("/my-signups?email=uebersicht%40e2e.test");
    await expect(page.getByText("Übersicht anfordern")).toBeVisible();
    await page.getByRole("button", { name: "E-Mail senden" }).click();
    await expect(page.getByText("E-Mail wird gesendet")).toBeVisible();
    // The mail was attempted (and, by design of the E2E setup, not delivered)
    const log = await db.emailLog.findFirst({ where: { recipientEmail: "uebersicht@e2e.test" } });
    expect(log?.status).toMatch(/^FEHLER/);
  });
});
