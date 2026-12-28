/**
 * Consent to having an account (src/lib/consent.ts): a text that was live must
 * never change, because User.consentVersion says who agreed to it. If this
 * test fails, add a new version instead of updating the text here.
 */
import { expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { CONSENT_VERSIONS, consentText, isCurrentConsent } from "@/lib/consent";

const TEXTS = {
  de: [
    "2026-12",
    "Ja, ich bin einverstanden: Verein darf meinen Namen, meine E-Mail-Adresse und den Zeitpunkt meines letzten Logins " +
      "für mein Konto speichern, außerdem Telefonnummer und Signal-Nutzernamen, wenn ich sie dort eintrage. Ich weiß: " +
      "Das Konto zeigt, dass ich die Partei unterstütze. Das ist eine Angabe zu meiner politischen Meinung, und die ist " +
      "besonders geschützt (Art. 9 DSGVO).",
  ],
  en: [
    "2026-12-en",
    "Yes, I agree: Verein may store my name, my email address and the time of my last login for my account, and also my " +
      "phone number and Signal username if I enter them there. I understand: The account shows that I support the " +
      "party. That is information about my political opinions, which has special protection (Art. 9 GDPR).",
  ],
};

it.each(LOCALES)("%s: version and text belong together", (locale) => {
  expect([CONSENT_VERSIONS[locale], consentText(locale, "Verein")]).toEqual(TEXTS[locale]);
});

it("only the current versions count, in any language", () => {
  expect(["2026-12", "2026-12-en"].every(isCurrentConsent)).toBe(true);
  for (const value of ["2020-01", "2026-12-fr", "de", "", true, null, undefined]) expect(isCurrentConsent(value)).toBe(false);
});
