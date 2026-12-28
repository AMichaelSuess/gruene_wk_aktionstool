/**
 * German text for the errors the API sends (src/lib/api-errors.ts): what a
 * page shows when a request fails. Every code and every validation rule has
 * an entry here, so a new one cannot reach a page without German text.
 */
import type { ApiErrorBody, ApiErrorCode, ValidationIssue, ValidationRule } from "@/lib/api-errors";
import { CATEGORIES } from "@/lib/categories";
import type { DistrictStyle } from "@/lib/chapter";
import { allDistrictsLabel, districtWords, formatDistrict } from "@/lib/district-label";

const RATE_LIMITED = "Zu viele Anfragen. Bitte versuche es später erneut.";

type CodeText = (body: Partial<ApiErrorBody>, chapter: DistrictStyle) => string;

export const API_ERROR_TEXT: Record<ApiErrorCode, CodeText> = {
  unauthorized: () => "Nicht autorisiert",
  forbidden: () => "Kein Zugriff",
  rateLimited: () => RATE_LIMITED,
  emailRateLimited: () => "Zu viele Anfragen für diese E-Mail-Adresse. Bitte versuche es später erneut.",
  passwordRateLimited: () => "Zu viele Fehlversuche. Bitte versuche es in 15 Minuten erneut.",
  bodyTooLarge: () => "Anfrage zu groß",
  invalidRequest: () => "Ungültige Anfrage",
  validation: () => "Validierungsfehler",
  serverError: () => "Serverfehler",
  alreadyRunning: () => "Läuft bereits",
  actionNotFound: () => "Aktion nicht gefunden",
  actionUnavailable: () => "Aktion nicht verfügbar",
  actionFull: () => "Aktion ist bereits voll",
  signupFailed: () => "Fehler bei der Anmeldung",
  signupNotFound: () => "Anmeldung nicht gefunden",
  signupLocked: () => "Die Aktion hat schon begonnen. Deine Angaben lassen sich nicht mehr ändern.",
  invalidUnsubscribeLink: () => "Ungültiger Abmelde-Link",
  invalidEmail: () => "Ungültige E-Mail-Adresse",
  invalidLoginLink: () => "Dieser Anmelde-Link funktioniert nicht mehr.",
  invalidPasswordLink: () => "Dieser Link funktioniert nicht mehr.",
  invalidKeepLink: () => "Dieser Link funktioniert nicht mehr.",
  userNotFound: () => "Benutzer*in nicht gefunden",
  noPasswordLogin: () => "Freiwillige haben kein Passwort. Sie melden sich nur mit dem Link aus der E-Mail an.",
  staffCannotDeleteSelf: () => "Dieses Konto kann nur ein Admin löschen. Bitte wende dich an einen Admin.",
  userInactive: () => "Das Konto ist deaktiviert. Bitte aktiviere es zuerst.",
  cannotResetOwnPassword: () => "Dein eigenes Passwort änderst du unter „Mein Konto“.",
  emailTaken: () => "Es gibt schon ein Konto mit dieser E-Mail-Adresse. Schau auch in der Liste der Freiwilligen nach.",
  cannotChangeOwnRole: () => "Du kannst dir die Admin-Rolle nicht selbst entziehen und dich nicht selbst deaktivieren.",
  cannotDeleteSelf: () => "Du kannst dich nicht selbst löschen.",
  platformAdminProtected: () => "Dieses Konto gehört einem Plattform-Admin. Nur ein anderer Plattform-Admin kann es ändern.",
  wrongPassword: () => "Das aktuelle Passwort ist falsch.",
  teamInUse: () => "Team kann nicht gelöscht werden, da es noch Mitglieder oder Aktionen hat.",
  unknownTeam: () => "Mindestens ein ausgewähltes Team existiert nicht.",
  keepOwnTeam: () =>
    "Mindestens eines deiner eigenen Teams muss der Aktion zugeordnet bleiben, sonst kannst du sie nicht mehr bearbeiten.",
  removeForeignTeam: () =>
    "Teams, denen du nicht angehörst, kann nur die Person entfernen, die die Aktion angelegt hat, oder ein Admin.",
  districtNumberTaken: (_, chapter) =>
    `Diese Nummer ist bereits für einen anderen ${districtWords(chapter).singular} vergeben.`,
  noFile: () => "Keine Datei hochgeladen",
  fileTooLarge: () => "Datei zu groß (höchstens 5 MB)",
  notXlsx: () => "Bitte eine Excel-Datei im Format .xlsx hochladen",
  invalidXlsx: () => "Die Datei ist keine gültige Excel-Datei (.xlsx)",
  tooManyRows: (body) => `Zu viele Zeilen (höchstens ${body.limit} pro Datei)`,
  noValidRows: () => "Keine gültigen Zeilen",
  importFailed: () => "Fehler beim Verarbeiten der Datei",
};

/** Name of each field in a message, by its key in the request body; districts are named by the chapter */
const FIELD_LABELS: Record<string, string> = {
  title: "Titel",
  description: "Beschreibung",
  date: "Datum",
  startTime: "Startzeit",
  endTime: "Endzeit",
  address: "Adresse",
  category: "Kategorie",
  contactName: "Name der Ansprechperson",
  contactEmail: "E-Mail der Ansprechperson",
  contactPhone: "Telefonnummer",
  maxParticipants: "Max. Teilnehmer",
  teamIds: "Teams",
  teams: "Teams",
  actionIds: "Aktionen",
  ids: "Aktionen",
  firstName: "Vorname",
  lastName: "Nachname",
  email: "E-Mail-Adresse",
  phone: "Telefonnummer",
  signalName: "Signal-Nutzername",
  name: "Name",
  password: "Passwort",
  newPassword: "Passwort",
  consent: "Einwilligung",
  currentPassword: "Aktuelles Passwort",
  role: "Rolle",
  number: "Nummer",
  id: "ID",
};

type RuleText = (label: string, issue: ValidationIssue, chapter: DistrictStyle) => string;

const RULE_TEXT: Record<ValidationRule, RuleText> = {
  required: (label) => `${label} erforderlich`,
  missing: (label) => `${label} fehlt`,
  tooShort: (label, { limit }) => `${label} muss mindestens ${limit} Zeichen lang sein`,
  tooLong: (label, { limit }) => `${label} darf höchstens ${limit} Zeichen lang sein`,
  tooMany: (label, { limit }) => `Höchstens ${limit} ${label}`,
  lineBreaks: (label) => `${label} darf keine Zeilenumbrüche enthalten`,
  invalidCharacters: (label) => `${label} enthält ungültige Zeichen`,
  invalidEmail: () => "Bitte gib eine gültige E-Mail-Adresse ein",
  emailTooLong: () => "E-Mail-Adresse ist zu lang",
  dateFormat: (label) => `${label} im Format JJJJ-MM-TT`,
  timeFormat: (label) => `${label} im Format HH:MM`,
  dateInPast: () => "Das Datum darf nicht in der Vergangenheit liegen",
  endBeforeStart: () => "Endzeit muss nach der Startzeit liegen",
  notPositive: (label) => `${label} muss eine positive ganze Zahl sein`,
  invalidPhone: () => "Bitte gib eine gültige Telefonnummer ein",
  invalidSignalName: () => "Bitte gib deinen Signal-Nutzernamen ein (Format: name.123)",
  phoneOrSignal: () => "Bitte gib eine Telefonnummer oder einen Signal-Nutzernamen an",
  passwordUnchanged: () => "Das neue Passwort muss sich vom aktuellen unterscheiden",
  invalidCategory: () => `Kategorie fehlt oder ungültig (erlaubt: ${CATEGORIES.map((c) => c.label).join(", ")})`,
  unknownDistrict: (label, { value, districts }, chapter) =>
    value === undefined
      ? `${label} fehlt oder ist unbekannt`
      : `${label} „${value}“ unbekannt (möglich: ${[
          ...(districts ?? []).map((d) => formatDistrict(chapter, d)),
          allDistrictsLabel(chapter),
        ].join(", ")})`,
  unknownTeam: (_, { value }) => `Unbekanntes Team: ${value}`,
  invalidUrl: (label) => `${label} muss eine vollständige Web-Adresse sein, z. B. https://www.example.org`,
  invalidEmbedDomain: () => "Bitte gib nur die Domain an, z. B. https://www.example.org",
  monthFormat: (label) => `${label} im Format JJJJ-MM`,
  emailOrContactUrl: () => "Bitte gib eine E-Mail-Adresse oder ein Kontaktformular an",
  duplicate: () => "Duplikat: Eine Aktion mit diesem Titel, Datum und Startzeit existiert bereits",
  invalid: (label) => `${label} ist ungültig`,
};

export const CONSENT_REQUIRED = "Bitte setze das Häkchen: Ohne deine Einwilligung geht es nicht";

/** Wording for one field and rule that differs from the general one */
const FIELD_RULE_TEXT: Record<string, RuleText> = {
  "password.required": () => "Bitte gib dein Passwort ein",
  "currentPassword.required": () => "Bitte gib dein aktuelles Passwort ein",
  "districtId.required": (label) => `Bitte ${label} auswählen`,
  "category.required": () => "Bitte wähle eine Art der Aktion",
  "consent.required": () => CONSENT_REQUIRED,
  "privacy.required": () => "Du musst der Datenschutzerklärung zustimmen",
  "actionIds.required": () => "Bitte wähle mindestens eine Aktion",
  "ids.required": () => "Bitte wähle mindestens eine Aktion",
  "actionIds.tooMany": (_, { limit }) => `Bitte wähle höchstens ${limit} Aktionen auf einmal`,
  "ids.tooMany": (_, { limit }) => `Bitte wähle höchstens ${limit} Aktionen auf einmal`,
};

/** In the preview of an Excel import, named after the columns of the template */
const EXCEL_FIELD_RULE_TEXT: Record<string, RuleText> = {
  "contactName.missing": () => "Ansprechperson Name fehlt",
  "contactEmail.invalidEmail": () => "Ungültige E-Mail der Ansprechperson",
  "contactPhone.missing": () => "Telefon der Ansprechperson fehlt",
};

/** The team pages call the name of a team "Teamname" */
export const TEAM_LABELS = { name: "Teamname" };

export interface IssueTextOptions {
  /** "excel" for the rows of an import preview */
  context?: "excel";
  /** Field names for this page, e.g. { name: "Teamname" } */
  labels?: Record<string, string>;
}

/** The texts with the words of the chapter. Components get them from useErrorText(). */
export function errorTexts(chapter: DistrictStyle) {
  return {
    /** What is wrong with a field, as a sentence for the person who filled it in */
    issueText: (issue: ValidationIssue, options?: IssueTextOptions) => issueText(chapter, issue, options),
    /**
     * German text for a failed request: the first rejected field of a validation
     * error, the text for the error code, or `fallback` when the body has neither.
     */
    apiErrorText: (body: Partial<ApiErrorBody> | null | undefined, fallback: string, options?: IssueTextOptions) =>
      apiErrorText(chapter, body, fallback, options),
  };
}

function fieldLabel(chapter: DistrictStyle, field: string): string {
  if (field === "districtId" || field === "district") return districtWords(chapter).singular;
  return FIELD_LABELS[field] ?? field;
}

function issueText(chapter: DistrictStyle, issue: ValidationIssue, options: IssueTextOptions = {}): string {
  const field = issue.field.split(".")[0];
  const label = options.labels?.[field] ?? fieldLabel(chapter, field);
  const key = `${field}.${issue.rule}`;
  const text =
    (options.context === "excel" ? EXCEL_FIELD_RULE_TEXT[key] : undefined) ??
    FIELD_RULE_TEXT[key] ??
    RULE_TEXT[issue.rule];
  return text(label, issue, chapter);
}

function apiErrorText(
  chapter: DistrictStyle,
  body: Partial<ApiErrorBody> | null | undefined,
  fallback: string,
  options: IssueTextOptions = {}
): string {
  if (!body?.code) return fallback;
  const firstIssue = body.issues?.[0];
  if (body.code === "validation" && firstIssue) return issueText(chapter, firstIssue, options);
  const text = API_ERROR_TEXT[body.code] as CodeText | undefined;
  return text ? text(body, chapter) : fallback;
}

/** The part of an input, select or textarea that says what the browser finds wrong with it */
export interface CheckedField {
  type: string;
  validity: Partial<ValidityState>;
  minLength?: number;
  maxLength?: number;
  min?: string;
  max?: string;
}

/** What the browser finds wrong with a field, instead of the message in its own language */
export function fieldErrorText(field: CheckedField, requiredText?: string): string {
  const { type, validity } = field;
  // A half-typed date or number counts as empty too, so this comes first
  if (validity.badInput) {
    if (type === "number") return "Bitte gib eine Zahl ein";
    if (type === "date") return "Bitte gib ein vollständiges Datum ein";
    if (type === "time") return "Bitte gib eine vollständige Uhrzeit ein";
  }
  if (validity.valueMissing) {
    if (requiredText) return requiredText;
    if (type === "checkbox") return "Bitte setze das Häkchen";
    return type === "select-one" ? "Bitte wähle etwas aus" : "Bitte fülle dieses Feld aus";
  }
  if (validity.typeMismatch && type === "email") return "Bitte gib eine gültige E-Mail-Adresse ein";
  if (validity.tooShort) return `Bitte gib mindestens ${field.minLength} Zeichen ein`;
  if (validity.tooLong) return `Bitte gib höchstens ${field.maxLength} Zeichen ein`;
  if (validity.rangeUnderflow) return `Der kleinste mögliche Wert ist ${field.min}`;
  if (validity.rangeOverflow) return `Der größte mögliche Wert ist ${field.max}`;
  if (validity.stepMismatch && type === "number") return "Bitte gib eine ganze Zahl ein";
  return "Bitte prüfe deine Eingabe";
}
