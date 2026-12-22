import { z } from "zod";
import { CATEGORY_VALUES, CATEGORIES } from "@/lib/kategorien";
import { DISTRICT_LABEL } from "@/lib/wahlkreis-label";
import { DESCRIPTION_MAX } from "@/lib/beschreibung";
import { todayInBerlin } from "@/lib/aktion-zeit";

// E-Mail-Adressen werden immer getrimmt und kleingeschrieben gespeichert/verglichen,
// damit z. B. "Max@Domain.de" und "max@domain.de" als dieselbe Adresse behandelt werden
// (siehe: fehlende Anmeldungen in der "Meine Aktionen"-Übersichtsmail durch Groß-/Kleinschreibung).
const emailSchema = (message = "Bitte gib eine gültige E-Mail-Adresse ein") =>
  z.string().trim().toLowerCase().max(254, "E-Mail-Adresse ist zu lang").email(message);

// Passwords of managed accounts. bcrypt ignores everything after 72 bytes,
// so longer passwords would only seem stronger (umlauts count as 2 bytes).
const passwordSchema = z
  .string()
  .min(12, "Passwort muss mindestens 12 Zeichen lang sein")
  .refine((pw) => new TextEncoder().encode(pw).length <= 72, {
    message: "Passwort darf höchstens 72 Zeichen lang sein",
  });

// No line breaks or other control characters in public free-text names:
// they end up line by line in the Signal text export experts paste into chats.
const NO_CONTROL_CHARACTERS = /^[^\p{Cc}]*$/u;

// Einzeiliger Freitext (Namen, Titel, Adressen) mit Laengengrenze
const singleLine = (label: string, min: number, max: number, minMessage = `${label} muss mindestens ${min} Zeichen lang sein`) =>
  z
    .string()
    .trim()
    .min(min, minMessage)
    .max(max, `${label} darf höchstens ${max} Zeichen lang sein`)
    .regex(NO_CONTROL_CHARACTERS, `${label} darf keine Zeilenumbrüche enthalten`);

// Optional multi-line text such as the description of an Aktion. Line breaks
// (normalised to \n) and tabs are allowed, other control characters are not.
// An empty field is stored as null.
const MULTI_LINE_WITHOUT_CONTROL_CHARACTERS = /^(?:[^\p{Cc}]|[\n\t])*$/u;
const multiLineOptional = (label: string, max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .max(max, `${label} darf höchstens ${max} Zeichen lang sein`)
        .regex(MULTI_LINE_WITHOUT_CONTROL_CHARACTERS, `${label} enthält ungültige Zeichen`)
    )
    .transform((s) => s || null)
    .optional()
    .nullable();

// Team-IDs (cuids) in Formularen; bounded so a request cannot carry huge lists
const teamIdsSchema = z.array(z.string().max(40)).max(50, "Höchstens 50 Teams");

export const loginSchema = z.object({
  email: emailSchema(),
  password: z.string().min(1, "Bitte gib dein Passwort ein"),
});

export const userSchema = z.object({
  name: singleLine("Name", 2, 100),
  email: emailSchema(),
  password: passwordSchema,
  role: z.enum(["ADMIN", "EXPERT"]),
  teamIds: teamIdsSchema.optional().default([]),
});

export const userUpdateSchema = z.object({
  id: z.string().min(1, "ID fehlt"),
  name: singleLine("Name", 2, 100).optional(),
  email: emailSchema().optional(),
  password: passwordSchema.optional(),
  role: z.enum(["ADMIN", "EXPERT"]).optional(),
  active: z.boolean().optional(),
  teamIds: teamIdsSchema.optional(),
});

export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

// Eigenen Namen aendern (alle eingeloggten Rollen)
export const accountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name muss mindestens 2 Zeichen lang sein")
    .max(100, "Name darf höchstens 100 Zeichen lang sein")
    .regex(NO_CONTROL_CHARACTERS, "Name darf keine Zeilenumbrüche enthalten"),
});

// Eigenes Passwort aendern (alle eingeloggten Rollen)
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Bitte gib dein aktuelles Passwort ein").max(200),
    newPassword: passwordSchema,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "Das neue Passwort muss sich vom aktuellen unterscheiden",
    path: ["newPassword"],
  });

export const teamSchema = z.object({
  name: singleLine("Teamname", 2, 100),
  districtId: z.string().optional().nullable(),
});

// Felder einer Aktion; die Datumsregel unterscheidet sich zwischen Anlegen und Bearbeiten
const actionFields = z.object({
  title: singleLine("Titel", 3, 200),
  // Fehlt das Feld beim Bearbeiten, bleibt die Beschreibung unveraendert
  description: multiLineOptional("Beschreibung", DESCRIPTION_MAX),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum im Format JJJJ-MM-TT"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Startzeit im Format HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Endzeit im Format HH:MM"),
  address: singleLine("Adresse", 5, 300),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  // null = alle Wahlkreise; muss bewusst gewählt werden, fehlt das Feld, ist es ein Fehler
  districtId: z
    .string({ error: `Bitte ${DISTRICT_LABEL} auswählen` })
    .min(1, `Bitte ${DISTRICT_LABEL} auswählen`)
    .nullable(),
  category: z.enum(CATEGORY_VALUES, { error: "Bitte wähle eine Art der Aktion" }),
  contactName: singleLine("Name der Ansprechperson", 2, 100, "Name der Ansprechperson erforderlich"),
  contactEmail: emailSchema(),
  contactPhone: singleLine("Telefonnummer", 5, 50, "Telefonnummer erforderlich"),
  maxParticipants: z.number().int().positive().optional().nullable(),
  // Fehlt das Feld beim Bearbeiten, bleibt die Team-Zuordnung unveraendert
  teamIds: teamIdsSchema.optional(),
}).refine(
  (data) => data.startTime < data.endTime,
  { message: "Endzeit muss nach der Startzeit liegen", path: ["endTime"] }
);

export const DATE_IN_PAST_ERROR = "Das Datum darf nicht in der Vergangenheit liegen";

// Aktionen fuer heute sind erlaubt: auch kurzfristige Aktionen sollen eingetragen werden koennen
export const actionSchema = actionFields.refine(
  (data) => data.date >= todayInBerlin(),
  { message: DATE_IN_PAST_ERROR, path: ["date"] }
);

/**
 * Beim Bearbeiten darf das bisherige Datum bleiben, auch wenn der Tag schon da
 * oder vorbei ist: am Aktionstag aendern sich Treffpunkt oder Ansprechperson am
 * ehesten, und nachtraegliche Korrekturen sollen moeglich sein. Nur ein neues
 * Datum darf nicht in der Vergangenheit liegen.
 */
export function actionUpdateSchema(previousDate: string) {
  return actionFields.refine(
    (data) => data.date === previousDate || data.date >= todayInBerlin(),
    { message: DATE_IN_PAST_ERROR, path: ["date"] }
  );
}

export const signupSchema = z.object({
  actionIds: z
    .array(z.string().max(40))
    .min(1, "Bitte wähle mindestens eine Aktion")
    .max(100, "Bitte wähle höchstens 100 Aktionen auf einmal"),
  firstName: z
    .string()
    .trim()
    .min(2, "Vorname muss mindestens 2 Zeichen lang sein")
    .max(100, "Vorname darf höchstens 100 Zeichen lang sein")
    .regex(NO_CONTROL_CHARACTERS, "Vorname darf keine Zeilenumbrüche enthalten"),
  lastName: z
    .string()
    .trim()
    .min(2, "Nachname muss mindestens 2 Zeichen lang sein")
    .max(100, "Nachname darf höchstens 100 Zeichen lang sein")
    .regex(NO_CONTROL_CHARACTERS, "Nachname darf keine Zeilenumbrüche enthalten"),
  email: emailSchema(),
  phone: z
    .string()
    .refine(
      (val) => !val || /^[\d\s+\-()\/]{6,20}$/.test(val),
      { message: "Bitte gib eine gültige Telefonnummer ein" }
    )
    .optional()
    .nullable(),
  signalName: z
    .string()
    .refine(
      (val) => !val || /^[a-zA-Z0-9_]{2,32}\.\d+$/.test(val),
      { message: "Bitte gib deinen Signal-Nutzernamen ein (Format: name.123)" }
    )
    .optional()
    .nullable(),
  privacy: z.literal(true, {
    error: "Du musst der Datenschutzerklärung zustimmen",
  }),
  honeypot: z.string().max(0).optional(),
}).refine(
  (data) => (data.phone && data.phone.length > 0) || (data.signalName && data.signalName.length > 0),
  { message: "Bitte gib eine Telefonnummer oder einen Signal-Nutzernamen an", path: ["phone"] }
);

export const excelRowSchema = z.object({
  title: singleLine("Titel", 1, 200, "Titel fehlt"),
  description: multiLineOptional("Beschreibung", DESCRIPTION_MAX),
  date: z.string().min(1, "Datum fehlt"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Startzeit im Format HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Endzeit im Format HH:MM"),
  address: singleLine("Adresse", 1, 300, "Adresse fehlt"),
  // Die Upload-Route ordnet Name oder Nummer aus der Datei vorher einem vorhandenen Eintrag zu
  // null = "alle" in der Datei
  district: z.number({ error: `${DISTRICT_LABEL} fehlt oder ist unbekannt` }).int().positive().nullable(),
  category: z.enum(CATEGORY_VALUES, { error: `Kategorie fehlt oder ungültig (erlaubt: ${CATEGORIES.map((k) => k.label).join(", ")})` }),
  contactName: singleLine("Name der Ansprechperson", 1, 100, "Ansprechperson Name fehlt"),
  contactEmail: emailSchema("Ungültige E-Mail der Ansprechperson"),
  contactPhone: singleLine("Telefonnummer", 1, 50, "Telefon der Ansprechperson fehlt"),
  maxParticipants: z.number().int().positive().optional().nullable(),
  // Team-Namen aus der optionalen Spalte "Teams"; leer = Auswahl beim Hochladen
  teams: z.array(z.string().max(100)).max(50, "Höchstens 50 Teams").optional(),
}).refine(
  (data) => data.startTime < data.endTime,
  { message: "Endzeit muss nach der Startzeit liegen", path: ["endTime"] }
);

export const bulkCategorySchema = z.object({
  ids: z
    .array(z.string().max(40))
    .min(1, "Bitte wähle mindestens eine Aktion")
    .max(1000, "Bitte wähle höchstens 1000 Aktionen auf einmal"),
  category: z.enum(CATEGORY_VALUES, { error: "Bitte wähle eine Art der Aktion" }),
});

export const districtUpdateSchema = z.object({
  id: z.string().min(1, "ID fehlt"),
  name: singleLine("Name", 2, 100),
  number: z.number().int().positive("Nummer muss eine positive ganze Zahl sein"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type UserInput = z.infer<typeof userSchema>;
export type TeamInput = z.infer<typeof teamSchema>;
export type ActionInput = z.infer<typeof actionSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ExcelRowInput = z.infer<typeof excelRowSchema>;
export type BulkCategoryInput = z.infer<typeof bulkCategorySchema>;
export type DistrictUpdateInput = z.infer<typeof districtUpdateSchema>;
