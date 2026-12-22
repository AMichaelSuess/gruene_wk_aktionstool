import { describe, it, expect } from "vitest";
import {
  escapeHtml,
  signupConfirmationEmail,
  changeEmail,
  cancellationEmail,
  mySignupsEmail,
  reminderEmail,
  dailySummaryEmail,
} from "@/lib/email-templates";

const EVIL = '<a href="https://evil.example">Hier klicken</a>';
const ESCAPED = "&lt;a href=&quot;https://evil.example&quot;&gt;Hier klicken&lt;/a&gt;";

const action = {
  title: EVIL,
  date: new Date("2026-11-14"),
  startTime: "10:00",
  endTime: "13:00",
  address: EVIL,
  contactName: EVIL,
  contactEmail: "anna@example.org",
  contactPhone: EVIL,
};

const signup = {
  firstName: EVIL,
  lastName: EVIL,
  email: "erika@example.org",
  phone: EVIL,
  signalName: null,
};

function expectNoInjection(html: string) {
  expect(html).not.toContain("evil.example\"");
  expect(html).not.toContain("<a href=\"https://evil");
  expect(html).toContain(ESCAPED);
}

describe("escapeHtml", () => {
  it("masks all HTML-significant characters", () => {
    expect(escapeHtml(`<>&"'`)).toBe("&lt;&gt;&amp;&quot;&#39;");
  });

  it("leaves normal text untouched", () => {
    expect(escapeHtml("Müllerstraße 1, 13353 Berlin")).toBe("Müllerstraße 1, 13353 Berlin");
  });
});

describe("email templates escape user input", () => {
  it("anmeldebestaetigungEmail", () => {
    expectNoInjection(signupConfirmationEmail(EVIL, "erika@example.org", [action], ["tok"]).html);
  });

  it("aenderungsEmail", () => {
    const { html } = changeEmail(action, [{ field: "Adresse", oldValue: EVIL, newValue: EVIL }], "tok");
    expectNoInjection(html);
  });

  it("absageEmail", () => {
    expectNoInjection(cancellationEmail(action).html);
  });

  it("meineAktionenEmail", () => {
    expectNoInjection(mySignupsEmail([{ ...action, cancelToken: "tok" }]).html);
  });

  it("erinnerungsEmail", () => {
    expectNoInjection(reminderEmail(EVIL, [{ ...action, cancelToken: "tok" }]).html);
  });

  it("tagesUebersichtEmail", () => {
    const { html } = dailySummaryEmail(
      EVIL,
      new Date("2026-11-13"),
      [{ ...action, signups: [signup, { ...signup, signalName: EVIL }] }],
      [{ ...action, signups: [signup] }],
      [{ firstName: EVIL, lastName: EVIL, actionTitle: EVIL, actionDate: new Date("2026-11-14") }]
    );
    expectNoInjection(html);
  });

  it("encodes the cancel token in the unsubscribe URL", () => {
    const { html } = cancellationEmail(action);
    expect(html).not.toContain("token=");
    const mail = reminderEmail("Erika", [{ ...action, cancelToken: 'a"b&c' }]);
    expect(mail.html).toContain("token=a%22b%26c");
  });
});
