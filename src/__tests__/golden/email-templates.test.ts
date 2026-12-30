/**
 * Golden masters of every email: subject and HTML for fixed data, stored in
 * src/__tests__/golden/emails/, the English ones in emails/en/. A refactoring that must not change what
 * volunteers and contact persons receive has to leave every file unchanged.
 * Open a file in a browser to see the email.
 *
 * After an intended change: `npx vitest run src/__tests__/golden -u`, then
 * review the diff.
 *
 * Rendered with the settings of Berlin-Mitte (chapter-fixtures.ts) and a fixed environment (pinned-env.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import type { Email } from "@/lib/email-templates";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { IMPORT_TIMEOUT, importPinned, unpinEnv } from "./pinned-env";

type Templates = typeof import("@/lib/email-templates");
let t: Templates;

beforeAll(async () => {
  t = await importPinned(() => import("@/lib/email-templates"));
}, IMPORT_TIMEOUT);

afterAll(unpinEnv);

async function expectGoldenEmail(name: string, { subject, html, locale }: Email) {
  const folder = locale === "de" ? "emails" : `emails/${locale}`;
  await expect(`<!-- subject: ${subject} -->\n${html}\n`).toMatchFileSnapshot(`./${folder}/${name}.html`);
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

const CREATE_ACCOUNT = {
  kind: "create",
  url: `https://actions.example.org/login/create-account#token=${"0".repeat(64)}&email=mia%40example.org`,
} as const;
const VIEW_ACCOUNT = { kind: "view", url: "https://actions.example.org/my-signups?email=mia%40example.org" } as const;

describe.each(LOCALES)("Golden master: emails (%s)", (locale) => {
  it("confirmation to someone with an account", async () => {
    await expectGoldenEmail("signup-confirmation-account", t.signupConfirmationEmail(locale, BERLIN_MITTE, "Mia", VIEW_ACCOUNT, [infoStand], [TOKEN_A]));
  });

  it("confirmation of a sign-up for two actions", async () => {
    await expectGoldenEmail(
      "signup-confirmation",
      t.signupConfirmationEmail(locale, BERLIN_MITTE, "Mia", CREATE_ACCOUNT, [infoStand, canvassing], [TOKEN_A, TOKEN_B]),
    );
  });

  it("confirmation without unsubscribe links", async () => {
    const { id: _, ...withoutId } = infoStand;
    await expectGoldenEmail("signup-confirmation-without-token", t.signupConfirmationEmail(locale, BERLIN_MITTE, "Mia", null, [withoutId]));
  });

  it("change of an action", async () => {
    await expectGoldenEmail(
      "change",
      t.changeEmail(
        locale, BERLIN_MITTE, "Mia",
        infoStand,
        [
          { field: "startTime", oldValue: "09:00", newValue: "10:00" },
          { field: "address", oldValue: "Nettelbeckplatz", newValue: "Leopoldplatz, 13353 Berlin" },
        ],
        TOKEN_A,
      ),
    );
  });

  it("cancellation of an action", async () => {
    await expectGoldenEmail("cancellation", t.cancellationEmail(locale, BERLIN_MITTE, "Mia", canvassing));
  });

  it("cancelled action takes place after all", async () => {
    await expectGoldenEmail("reactivation", t.reactivationEmail(locale, BERLIN_MITTE, "Mia", canvassing, TOKEN_A));
  });

  it.each([
    [false, "account-deletion-notice"],
    [true, "account-deletion-reminder"],
  ])("inactive account will be deleted (reminder: %s)", async (reminder, file) => {
    const link = "https://actions.example.org/login/keep-account#token=user-1.1798700000000.0123456789abcdef";
    await expectGoldenEmail(file, t.accountDeletionEmail(locale, BERLIN_MITTE, { firstName: "Mia <Muster>", day: "2028-01-26", link, reminder }));
  });

  it("reminder the day before", async () => {
    await expectGoldenEmail("reminder", t.reminderEmail(locale, BERLIN_MITTE, "Mia", [{ ...infoStand, cancelToken: TOKEN_A }]));
  });

  it.each([
    ["staff", "login-link"],
    ["volunteer", "login-link-volunteer"],
    ["newAccount", "login-link-new-account"],
    ["join", "login-link-join"],
  ] as const)("login link: %s", async (recipient, file) => {
    await expectGoldenEmail(file, t.loginLinkEmail(locale, BERLIN_MITTE, `https://actions.example.org/login/confirm#token=${TOKEN_A}`, recipient));
  });

  it("invitation of someone who has a password from another chapter", async () => {
    await expectGoldenEmail("invitation-with-password", t.membershipEmail(locale, BERLIN_MITTE, "Erna <Kontakt>", "erna+x@example.org"));
  });

  it("invitation to choose a password", async () => {
    await expectGoldenEmail(
      "invitation",
      t.invitationEmail(locale, BERLIN_MITTE, "Erna <Kontakt>", "https://actions.example.org/login/set-password#token=0123456789abcdef"),
    );
  });

  it("link for a new password", async () => {
    await expectGoldenEmail(
      "password-link",
      t.passwordLinkEmail(locale, BERLIN_MITTE, "Erna <Kontakt>", "https://actions.example.org/login/set-password#token=0123456789abcdef"),
    );
  });

  it("notice about a new password", async () => {
    await expectGoldenEmail("password-changed", t.passwordChangedEmail(locale, BERLIN_MITTE, "Erna <Kontakt>"));
  });

  it("notice about a changed email address", async () => {
    await expectGoldenEmail("email-changed", t.emailChangedEmail(locale, BERLIN_MITTE, "Erna <Kontakt>"));
  });

  it.each(["added", "removed", "newAddress"] as const)("notice to the other platform admins: %s", async (change) => {
    const mail = t.platformAdminsEmail(locale, BERLIN_MITTE, "Erna <Kontakt>", { change, name: "Paula <Neu>", email: "paula@example.org" });
    await expectGoldenEmail(`platform-admins-${change.toLowerCase()}`, mail);
  });

  it("daily summary for a contact person", async () => {
    await expectGoldenEmail(
      "daily-summary",
      t.dailySummaryEmail(
        locale, BERLIN_MITTE, "Erna Kontakt",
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
    await expectGoldenEmail("daily-summary-empty", t.dailySummaryEmail(locale, BERLIN_MITTE, "Erna Kontakt", new Date("2027-03-01T00:00:00Z"), []));
  });
});
