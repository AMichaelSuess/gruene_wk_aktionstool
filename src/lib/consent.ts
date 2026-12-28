/**
 * Consent to having an account: it shows that someone supports the party,
 * which is a political opinion (Art. 9 GDPR). Everyone is asked once, whatever
 * their role: when creating the account, or at the next login.
 *
 * `User.consentVersion` says which wording someone agreed to. So never change
 * a text that was live: add a new version. Whoever agreed to an older one is
 * not asked again by itself.
 */
const CONSENT_TEXTS = {
  "2026-12": (organization: string) =>
    `Ja, ich bin einverstanden: ${organization} darf meinen Namen, meine E-Mail-Adresse und den Zeitpunkt meines ` +
    "letzten Logins für mein Konto speichern, außerdem Telefonnummer und Signal-Nutzernamen, wenn ich sie dort " +
    "eintrage. Ich weiß: Das Konto zeigt, dass ich die Partei unterstütze. Das ist " +
    "eine Angabe zu meiner politischen Meinung, und die ist besonders geschützt (Art. 9 DSGVO).",
};

export const CONSENT_VERSION = "2026-12" satisfies keyof typeof CONSENT_TEXTS;

/** `fullName` is the name of the chapter: whoever changes it changes the text people see */
export const consentText = (fullName: string) => CONSENT_TEXTS[CONSENT_VERSION](fullName);

/** Fields to store when someone has just agreed */
export const consentFields = () => ({ consentAt: new Date(), consentVersion: CONSENT_VERSION });
