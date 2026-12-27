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

const infoStand = {
  id: "action-info-stand",
  title: "Infostand am Leopoldplatz",
  description: "Wir verteilen Flyer und sprechen mit Leuten.\nBitte bequeme Schuhe mitbringen.",
  date: new Date("2027-03-06T00:00:00Z"),
  startTime: "10:00",
  endTime: "13:00",
  address: "Leopoldplatz, 13353 Berlin",
  contactName: "Erna Kontakt",
  contactEmail: "erna@example.org",
  contactPhone: "030 1234567",
};

// Form input with characters that must be escaped
const canvassing = {
  id: "action-canvassing",
  title: "Haustür <Wedding> & Gesundbrunnen",
  description: null,
  date: new Date("2027-03-07T00:00:00Z"),
  startTime: "17:30",
  endTime: "19:00",
  address: "Badstraße 1 \"Hinterhof\"",
  contactName: "Kai Kontakt",
  contactEmail: "kai@example.org",
  contactPhone: "+49 170 7654321",
};

const TOKEN_A = "a".repeat(64);
const TOKEN_B = "b".repeat(64);

describe("Golden master: emails", () => {
  it("confirmation of a sign-up for two actions", async () => {
    await expectGoldenEmail(
      "signup-confirmation",
      t.signupConfirmationEmail("Mia", "mia@example.org", [infoStand, canvassing], [TOKEN_A, TOKEN_B]),
    );
  });

  it("confirmation without unsubscribe links", async () => {
    const { id: _, ...withoutId } = infoStand;
    await expectGoldenEmail("signup-confirmation-without-token", t.signupConfirmationEmail("Mia", "mia@example.org", [withoutId]));
  });

  it("change of an action", async () => {
    await expectGoldenEmail(
      "change",
      t.changeEmail(
        infoStand,
        [
          { field: "Startzeit", oldValue: "09:00", newValue: "10:00" },
          { field: "Adresse", oldValue: "Nettelbeckplatz", newValue: "Leopoldplatz, 13353 Berlin" },
        ],
        TOKEN_A,
      ),
    );
  });

  it("cancellation of an action", async () => {
    await expectGoldenEmail("cancellation", t.cancellationEmail(canvassing));
  });

  it("overview of my sign-ups", async () => {
    await expectGoldenEmail(
      "my-signups",
      t.mySignupsEmail([
        { ...infoStand, cancelToken: TOKEN_A },
        { ...canvassing, cancelToken: TOKEN_B },
      ]),
    );
  });

  it("reminder the day before", async () => {
    await expectGoldenEmail("reminder", t.reminderEmail("Mia", [{ ...infoStand, cancelToken: TOKEN_A }]));
  });

  it("login link", async () => {
    await expectGoldenEmail("login-link", t.loginLinkEmail(`https://actions.example.org/login/confirm#token=${TOKEN_A}`));
  });

  it("invitation to choose a password", async () => {
    await expectGoldenEmail(
      "invitation",
      t.invitationEmail("Erna <Kontakt>", "https://actions.example.org/login/set-password#token=0123456789abcdef"),
    );
  });

  it("link for a new password", async () => {
    await expectGoldenEmail(
      "password-link",
      t.passwordLinkEmail("Erna <Kontakt>", "https://actions.example.org/login/set-password#token=0123456789abcdef"),
    );
  });

  it("notice about a new password", async () => {
    await expectGoldenEmail("password-changed", t.passwordChangedEmail("Erna <Kontakt>"));
  });

  it("notice about a changed email address", async () => {
    await expectGoldenEmail("email-changed", t.emailChangedEmail("Erna <Kontakt>"));
  });

  it("daily summary for a contact person", async () => {
    await expectGoldenEmail(
      "daily-summary",
      t.dailySummaryEmail(
        "Erna Kontakt",
        new Date("2027-03-01T00:00:00Z"),
        [
          {
            title: infoStand.title,
            date: infoStand.date,
            startTime: infoStand.startTime,
            signups: [
              { firstName: "Mia", lastName: "Muster", email: "mia@example.org", phone: "0170 1111111", signalName: null },
              { firstName: "Ole", lastName: "Beispiel", email: "ole@example.org", phone: null, signalName: "ole.42" },
            ],
          },
        ],
        [
          {
            title: canvassing.title,
            date: new Date("2027-03-02T00:00:00Z"),
            startTime: canvassing.startTime,
            endTime: canvassing.endTime,
            address: canvassing.address,
            signups: [{ firstName: "Ute", lastName: "Probe", email: "ute@example.org", phone: "030 999", signalName: null }],
          },
        ],
        [{ firstName: "Pia", lastName: "Absprung", actionTitle: infoStand.title, actionDate: infoStand.date }],
      ),
    );
  });

  it("daily summary without anything new", async () => {
    await expectGoldenEmail("daily-summary-empty", t.dailySummaryEmail("Erna Kontakt", new Date("2027-03-01T00:00:00Z"), []));
  });
});
