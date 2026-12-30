import type { Locale } from "@/i18n/locales";

/**
 * Consent to having an account: it shows that someone supports the party,
 * which is a political opinion (Art. 9 GDPR). Everyone is asked once, whatever
 * their role: when creating the account, or at the next login.
 *
 * `User.consentVersion` says which wording someone agreed to, and in which
 * language. So never change a text that was live: add a new version, in every
 * language. Whoever agreed to an older one, or in another language, is not
 * asked again by itself.
 */
export const CONSENT_TEXTS = {
  "2026-12": (organization: string) =>
    `Ja, ich bin einverstanden: ${organization} darf meinen Namen, meine E-Mail-Adresse und den Zeitpunkt meines ` +
    "letzten Logins für mein Konto speichern, außerdem Telefonnummer und Signal-Nutzernamen, wenn ich sie dort " +
    "eintrage. Ich weiß: Das Konto zeigt, dass ich die Partei unterstütze. Das ist " +
    "eine Angabe zu meiner politischen Meinung, und die ist besonders geschützt (Art. 9 DSGVO).",
  "2026-12-en": (organization: string) =>
    `Yes, I agree: ${organization} may store my name, my email address and the time of my last login for my ` +
    "account, and also my phone number and Signal username if I enter them there. I understand: The account shows " +
    "that I support the party. That is information about my political opinions, which has special protection " +
    "(Art. 9 GDPR).",
  // Since an account can be used in several chapters
  "2027-01": (organization: string) =>
    `Ja, ich bin einverstanden: ${organization} darf meinen Namen, meine E-Mail-Adresse und den Zeitpunkt meines ` +
    "letzten Logins für mein Konto speichern, außerdem Telefonnummer und Signal-Nutzernamen, wenn ich sie dort " +
    "eintrage. Wenn ich mein Konto auch bei anderen Kreisverbänden nutze, gilt das auch für sie. Ich weiß: Das Konto " +
    "zeigt, dass ich die Partei unterstütze. Das ist eine Angabe zu meiner politischen Meinung, und die ist besonders " +
    "geschützt (Art. 9 DSGVO).",
  "2027-01-en": (organization: string) =>
    `Yes, I agree: ${organization} may store my name, my email address and the time of my last login for my ` +
    "account, and also my phone number and Signal username if I enter them there. If I use my account in other " +
    "chapters, too, this also applies to them. I understand: The account shows that I support the party. That is " +
    "information about my political opinions, which has special protection (Art. 9 GDPR).",
};

export type ConsentVersion = keyof typeof CONSENT_TEXTS;

/** The current version in each language. A form sends the one it shows, and that one is stored. */
export const CONSENT_VERSIONS = { de: "2027-01", en: "2027-01-en" } as const satisfies Record<Locale, ConsentVersion>;

/** Whether someone agreed to a current text, in any language */
export const isCurrentConsent = (value: unknown): value is ConsentVersion =>
  Object.values(CONSENT_VERSIONS).some((version) => version === value);

const FOR_ONE_CHAPTER: (string | null)[] = ["2026-12", "2026-12-en"] satisfies ConsentVersion[];

/**
 * Whether the person still has to agree: nobody asked them yet, or only about one of the chapters
 * they use. A platform admin can use one they don't belong to.
 */
export const needsConsent = (account: { chapterId: string; consentAt: Date | null; consentVersion: string | null; memberships: { chapterId: string }[] }) =>
  !account.consentAt || (account.memberships.some(({ chapterId }) => chapterId !== account.chapterId) && FOR_ONE_CHAPTER.includes(account.consentVersion));

/** `fullName` is the name of the chapter: whoever changes it changes the text people see */
export const consentText = (locale: Locale, fullName: string) => CONSENT_TEXTS[CONSENT_VERSIONS[locale]](fullName);

/** Fields to store when someone has just agreed to this version */
export const consentFields = (version: ConsentVersion) => ({ consentAt: new Date(), consentVersion: version });
