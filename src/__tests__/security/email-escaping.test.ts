import { describe, it, expect } from "vitest";
import { BERLIN_MITTE } from "../chapter-fixtures";
import {
  escapeHtml,
  signupConfirmationEmail,
  changeEmail,
  cancellationEmail,
  reactivationEmail,
  accountDeletionEmail,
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
  it("signupConfirmationEmail", () => {
    for (const kind of ["create", "view"] as const) {
      expectNoInjection(signupConfirmationEmail("de", BERLIN_MITTE, EVIL, { kind, url: EVIL }, [action], ["tok"]).html);
    }
  });

  it("changeEmail", () => {
    const { html } = changeEmail("de", BERLIN_MITTE, EVIL, action, [{ field: "address", oldValue: EVIL, newValue: EVIL }], "tok");
    expectNoInjection(html);
  });

  it("cancellationEmail", () => {
    expectNoInjection(cancellationEmail("de", BERLIN_MITTE, EVIL, action).html);
  });

  it("reactivationEmail", () => {
    expectNoInjection(reactivationEmail("de", BERLIN_MITTE, EVIL, action, "tok").html);
  });

  it("accountDeletionEmail", () => {
    expectNoInjection(accountDeletionEmail("de", BERLIN_MITTE, { firstName: EVIL, day: "2028-01-26", link: EVIL, reminder: true }).html);
  });

  it("reminderEmail", () => {
    expectNoInjection(reminderEmail("de", BERLIN_MITTE, EVIL, [{ ...action, cancelToken: "tok" }]).html);
  });

  it("dailySummaryEmail", () => {
    const { html } = dailySummaryEmail(
      "de", BERLIN_MITTE, EVIL,
      new Date("2026-11-13"),
      [{ ...action, signups: [signup, { ...signup, signalName: EVIL }] }],
      [{ ...action, signups: [signup] }],
      [{ firstName: EVIL, lastName: EVIL, actionTitle: EVIL, actionDate: new Date("2026-11-14") }]
    );
    expectNoInjection(html);
  });

  it("encodes the cancel token in the unsubscribe URL", () => {
    const { html } = cancellationEmail("de", BERLIN_MITTE, "Erika", action);
    expect(html).not.toContain("token=");
    const mail = reminderEmail("de", BERLIN_MITTE, "Erika", [{ ...action, cancelToken: 'a"b&c' }]);
    expect(mail.html).toContain("token=a%22b%26c");
  });
});
