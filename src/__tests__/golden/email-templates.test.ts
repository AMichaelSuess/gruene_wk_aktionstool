/**
 * Golden masters of every email: subject and HTML for fixed data, stored in
 * src/__tests__/golden/emails/. A refactoring that must not change what
 * volunteers and contact persons receive has to leave every file unchanged.
 * Open a file in a browser to see the email.
 *
 * After an intended change: `npx vitest run src/__tests__/golden -u`, then
 * review the diff.
 *
 * Rendered with the built-in configuration defaults, see pinned-env.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMPORT_TIMEOUT, importPinned, unpinEnv } from "./pinned-env";

type Templates = typeof import("@/lib/email-templates");
let t: Templates;

beforeAll(async () => {
  t = await importPinned(() => import("@/lib/email-templates"));
}, IMPORT_TIMEOUT);

afterAll(unpinEnv);

async function expectGoldenEmail(name: string, email: { subject: string; html: string }) {
  await expect(`<!-- subject: ${email.subject} -->\n${email.html}\n`).toMatchFileSnapshot(`./emails/${name}.html`);
}

const infostand = {
  id: "aktion-infostand",
  titel: "Infostand am Leopoldplatz",
  beschreibung: "Wir verteilen Flyer und sprechen mit Leuten.\nBitte bequeme Schuhe mitbringen.",
  datum: new Date("2027-03-06T00:00:00Z"),
  startzeit: "10:00",
  endzeit: "13:00",
  adresse: "Leopoldplatz, 13353 Berlin",
  ansprechpersonName: "Erna Kontakt",
  ansprechpersonEmail: "erna@example.org",
  ansprechpersonTelefon: "030 1234567",
};

// Form input with characters that must be escaped
const haustuer = {
  id: "aktion-haustuer",
  titel: "Haustür <Wedding> & Gesundbrunnen",
  beschreibung: null,
  datum: new Date("2027-03-07T00:00:00Z"),
  startzeit: "17:30",
  endzeit: "19:00",
  adresse: "Badstraße 1 \"Hinterhof\"",
  ansprechpersonName: "Kai Kontakt",
  ansprechpersonEmail: "kai@example.org",
  ansprechpersonTelefon: "+49 170 7654321",
};

const TOKEN_A = "a".repeat(64);
const TOKEN_B = "b".repeat(64);

describe("Golden master: emails", () => {
  it("confirmation of a sign-up for two actions", async () => {
    await expectGoldenEmail(
      "anmeldebestaetigung",
      t.anmeldebestaetigungEmail("Mia", "mia@example.org", [infostand, haustuer], [TOKEN_A, TOKEN_B]),
    );
  });

  it("confirmation without unsubscribe links", async () => {
    const { id: _, ...ohneId } = infostand;
    await expectGoldenEmail("anmeldebestaetigung-ohne-token", t.anmeldebestaetigungEmail("Mia", "mia@example.org", [ohneId]));
  });

  it("change of an action", async () => {
    await expectGoldenEmail(
      "aenderung",
      t.aenderungsEmail(
        infostand,
        [
          { field: "Startzeit", oldValue: "09:00", newValue: "10:00" },
          { field: "Adresse", oldValue: "Nettelbeckplatz", newValue: "Leopoldplatz, 13353 Berlin" },
        ],
        TOKEN_A,
      ),
    );
  });

  it("cancellation of an action", async () => {
    await expectGoldenEmail("absage", t.absageEmail(haustuer));
  });

  it("overview of my sign-ups", async () => {
    await expectGoldenEmail(
      "meine-aktionen",
      t.meineAktionenEmail([
        { ...infostand, cancelToken: TOKEN_A },
        { ...haustuer, cancelToken: TOKEN_B },
      ]),
    );
  });

  it("reminder the day before", async () => {
    await expectGoldenEmail("erinnerung", t.erinnerungsEmail("Mia", [{ ...infostand, cancelToken: TOKEN_A }]));
  });

  it("daily summary for a contact person", async () => {
    await expectGoldenEmail(
      "tagesuebersicht",
      t.tagesUebersichtEmail(
        "Erna Kontakt",
        new Date("2027-03-01T00:00:00Z"),
        [
          {
            titel: infostand.titel,
            datum: infostand.datum,
            startzeit: infostand.startzeit,
            anmeldungen: [
              { vorname: "Mia", nachname: "Muster", email: "mia@example.org", telefon: "0170 1111111", signalName: null },
              { vorname: "Ole", nachname: "Beispiel", email: "ole@example.org", telefon: null, signalName: "ole.42" },
            ],
          },
        ],
        [
          {
            titel: haustuer.titel,
            datum: new Date("2027-03-02T00:00:00Z"),
            startzeit: haustuer.startzeit,
            endzeit: haustuer.endzeit,
            adresse: haustuer.adresse,
            anmeldungen: [{ vorname: "Ute", nachname: "Probe", email: "ute@example.org", telefon: "030 999", signalName: null }],
          },
        ],
        [{ vorname: "Pia", nachname: "Absprung", aktionTitel: infostand.titel, aktionDatum: infostand.datum }],
      ),
    );
  });

  it("daily summary without anything new", async () => {
    await expectGoldenEmail("tagesuebersicht-leer", t.tagesUebersichtEmail("Erna Kontakt", new Date("2027-03-01T00:00:00Z"), []));
  });
});
