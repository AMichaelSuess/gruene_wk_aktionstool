/**
 * Consent to having an account (src/lib/consent.ts): a text that was live must
 * never change, because User.consentVersion says who agreed to it. If this
 * test fails, add a new version instead of updating the text here.
 */
import { expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import { CONSENT_TEXTS, CONSENT_VERSIONS, consentText, isCurrentConsent, needsConsent } from "@/lib/consent";

const TEXTS: Record<keyof typeof CONSENT_TEXTS, string> = {
  "2026-12":
    "Ja, ich bin einverstanden: Verein darf meinen Namen, meine E-Mail-Adresse und den Zeitpunkt meines letzten Logins " +
      "für mein Konto speichern, außerdem Telefonnummer und Signal-Nutzernamen, wenn ich sie dort eintrage. Ich weiß: " +
      "Das Konto zeigt, dass ich die Partei unterstütze. Das ist eine Angabe zu meiner politischen Meinung, und die ist " +
      "besonders geschützt (Art. 9 DSGVO).",
  "2026-12-en":
    "Yes, I agree: Verein may store my name, my email address and the time of my last login for my account, and also my " +
      "phone number and Signal username if I enter them there. I understand: The account shows that I support the " +
      "party. That is information about my political opinions, which has special protection (Art. 9 GDPR).",
  "2027-01":
    "Ja, ich bin einverstanden: Verein darf meinen Namen, meine E-Mail-Adresse und den Zeitpunkt meines letzten Logins " +
      "für mein Konto speichern, außerdem Telefonnummer und Signal-Nutzernamen, wenn ich sie dort eintrage. Wenn ich mein " +
      "Konto auch bei anderen Kreisverbänden nutze, gilt das auch für sie. Ich weiß: Das Konto zeigt, dass ich die Partei " +
      "unterstütze. Das ist eine Angabe zu meiner politischen Meinung, und die ist besonders geschützt (Art. 9 DSGVO).",
  "2027-01-en":
    "Yes, I agree: Verein may store my name, my email address and the time of my last login for my account, and also my " +
      "phone number and Signal username if I enter them there. If I use my account in other chapters, too, this also " +
      "applies to them. I understand: The account shows that I support the party. That is information about my political " +
      "opinions, which has special protection (Art. 9 GDPR).",
};

it("every version keeps its text", () => {
  expect(Object.fromEntries(Object.entries(CONSENT_TEXTS).map(([version, text]) => [version, text("Verein")]))).toEqual(TEXTS);
});

it.each(LOCALES)("%s: the page shows the text of the version it sends", (locale) => {
  expect(CONSENT_VERSIONS).toEqual({ de: "2027-01", en: "2027-01-en" });
  expect(consentText(locale, "Verein")).toBe(TEXTS[CONSENT_VERSIONS[locale]]);
});

it("who agreed to the old text is asked again only once they belong to several chapters", () => {
  const consentAt = new Date();
  const asked = (consentVersion: string | null, chapters: number) =>
    needsConsent({ consentAt: consentVersion ? consentAt : null, consentVersion, chapterId: "a", memberships: ["a", "b"].slice(0, chapters).map((chapterId) => ({ chapterId })) });
  expect(asked("2026-12", 1)).toBe(false);
  expect(asked("2026-12-en", 2)).toBe(true);
  expect(asked("2027-01", 2)).toBe(false);
  expect(asked(null, 1)).toBe(true);
  // A platform admin in a chapter they don't belong to
  expect(needsConsent({ consentAt, consentVersion: "2026-12", chapterId: "b", memberships: [{ chapterId: "a" }] })).toBe(true);
});

it("only the current versions count, in any language", () => {
  expect(["2027-01", "2027-01-en"].every(isCurrentConsent)).toBe(true);
  for (const value of ["2020-01", "2026-12", "2026-12-en", "2027-01-fr", "de", "", true, null, undefined]) expect(isCurrentConsent(value)).toBe(false);
});
