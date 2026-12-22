import { z } from "zod";
import { CATEGORY_VALUES } from "@/lib/kategorien";
import { rule, type ValidationRule } from "@/lib/api-errors";
import { DESCRIPTION_MAX } from "@/lib/beschreibung";
import { todayInBerlin } from "@/lib/aktion-zeit";

// E-Mail-Adressen werden immer getrimmt und kleingeschrieben gespeichert/verglichen,
// damit z. B. "Max@Domain.de" und "max@domain.de" als dieselbe Adresse behandelt werden
// (siehe: fehlende Anmeldungen in der "Meine Aktionen"-Übersichtsmail durch Groß-/Kleinschreibung).
const emailSchema = () =>
  z.string().trim().toLowerCase().max(254, rule("emailTooLong")).email(rule("invalidEmail"));

// Passwords of managed accounts. bcrypt ignores everything after 72 bytes,
// so longer passwords would only seem stronger (umlauts count as 2 bytes).
const passwordSchema = z
  .string()
  .min(12, rule("tooShort"))
  .refine((pw) => new TextEncoder().encode(pw).length <= 72, {
    message: rule("tooLong"),
    params: { limit: 72 },
  });

// No line breaks or other control characters in public free-text names:
// they end up line by line in the Signal text export experts paste into chats.
const NO_CONTROL_CHARACTERS = /^[^\p{Cc}]*$/u;

// Einzeiliger Freitext (Namen, Titel, Adressen) mit Laengengrenze
const singleLine = (min: number, max: number, minRule: ValidationRule = "tooShort") =>
  z
    .string()
    .trim()
    .min(min, minRule)
    .max(max, rule("tooLong"))
    .regex(NO_CONTROL_CHARACTERS, rule("lineBreaks"));

// Optional multi-line text such as the description of an Aktion. Line breaks
// (normalised to \n) and tabs are allowed, other control characters are not.
// An empty field is stored as null.
const MULTI_LINE_WITHOUT_CONTROL_CHARACTERS = /^(?:[^\p{Cc}]|[\n\t])*$/u;
const multiLineOptional = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .max(max, rule("tooLong"))
        .regex(MULTI_LINE_WITHOUT_CONTROL_CHARACTERS, rule("invalidCharacters"))
    )
    .transform((s) => s || null)
    .optional()
    .nullable();

// Team-IDs (cuids) in Formularen; bounded so a request cannot carry huge lists
const teamIdsSchema = z.array(z.string().max(40)).max(50, rule("tooMany"));

export const loginSchema = z.object({
  email: emailSchema(),
  password: z.string().min(1, rule("required")),
});

export const userSchema = z.object({
  name: singleLine(2, 100),
  email: emailSchema(),
  password: passwordSchema,
  role: z.enum(["ADMIN", "EXPERT"]),
  teamIds: teamIdsSchema.optional().default([]),
});

export const userUpdateSchema = z.object({
  id: z.string().min(1, rule("missing")),
  name: singleLine(2, 100).optional(),
  email: emailSchema().optional(),
  password: passwordSchema.optional(),
  role: z.enum(["ADMIN", "EXPERT"]).optional(),
  active: z.boolean().optional(),
  teamIds: teamIdsSchema.optional(),
});

export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

// Eigenen Namen aendern (alle eingeloggten Rollen)
export const accountSchema = z.object({
  name: singleLine(2, 100),
});

// Eigenes Passwort aendern (alle eingeloggten Rollen)
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, rule("required")).max(200, rule("tooLong")),
    newPassword: passwordSchema,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: rule("passwordUnchanged"),
    path: ["newPassword"],
  });

export const teamSchema = z.object({
  name: singleLine(2, 100),
  districtId: z.string().optional().nullable(),
});

// Felder einer Aktion; die Datumsregel unterscheidet sich zwischen Anlegen und Bearbeiten
const actionFields = z.object({
  title: singleLine(3, 200),
  // Fehlt das Feld beim Bearbeiten, bleibt die Beschreibung unveraendert
  description: multiLineOptional(DESCRIPTION_MAX),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, rule("dateFormat")),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  address: singleLine(5, 300),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  // null = alle Wahlkreise; muss bewusst gewählt werden, fehlt das Feld, ist es ein Fehler
  districtId: z
    .string({ error: rule("required") })
    .min(1, rule("required"))
    .nullable(),
  category: z.enum(CATEGORY_VALUES, { error: rule("required") }),
  contactName: singleLine(2, 100, rule("required")),
  contactEmail: emailSchema(),
  contactPhone: singleLine(5, 50, rule("required")),
  maxParticipants: z.number().int(rule("notPositive")).positive(rule("notPositive")).optional().nullable(),
  // Fehlt das Feld beim Bearbeiten, bleibt die Team-Zuordnung unveraendert
  teamIds: teamIdsSchema.optional(),
}).refine(
  (data) => data.startTime < data.endTime,
  { message: rule("endBeforeStart"), path: ["endTime"] }
);

// Aktionen fuer heute sind erlaubt: auch kurzfristige Aktionen sollen eingetragen werden koennen
export const actionSchema = actionFields.refine(
  (data) => data.date >= todayInBerlin(),
  { message: rule("dateInPast"), path: ["date"] }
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
    { message: rule("dateInPast"), path: ["date"] }
  );
}

export const signupSchema = z.object({
  actionIds: z
    .array(z.string().max(40))
    .min(1, rule("required"))
    .max(100, rule("tooMany")),
  firstName: z
    .string()
    .trim()
    .min(2, rule("tooShort"))
    .max(100, rule("tooLong"))
    .regex(NO_CONTROL_CHARACTERS, rule("lineBreaks")),
  lastName: z
    .string()
    .trim()
    .min(2, rule("tooShort"))
    .max(100, rule("tooLong"))
    .regex(NO_CONTROL_CHARACTERS, rule("lineBreaks")),
  email: emailSchema(),
  phone: z
    .string()
    .refine(
      (val) => !val || /^[\d\s+\-()\/]{6,20}$/.test(val),
      { message: rule("invalidPhone") }
    )
    .optional()
    .nullable(),
  signalName: z
    .string()
    .refine(
      (val) => !val || /^[a-zA-Z0-9_]{2,32}\.\d+$/.test(val),
      { message: rule("invalidSignalName") }
    )
    .optional()
    .nullable(),
  privacy: z.literal(true, {
    error: rule("required"),
  }),
  honeypot: z.string().max(0).optional(),
}).refine(
  (data) => (data.phone && data.phone.length > 0) || (data.signalName && data.signalName.length > 0),
  { message: rule("phoneOrSignal"), path: ["phone"] }
);

export const excelRowSchema = z.object({
  title: singleLine(1, 200, rule("missing")),
  description: multiLineOptional(DESCRIPTION_MAX),
  date: z.string().min(1, rule("missing")),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  address: singleLine(1, 300, rule("missing")),
  // Die Upload-Route ordnet Name oder Nummer aus der Datei vorher einem vorhandenen Eintrag zu
  // null = "alle" in der Datei
  district: z.number({ error: rule("unknownDistrict") }).int().positive().nullable(),
  category: z.enum(CATEGORY_VALUES, { error: rule("invalidCategory") }),
  contactName: singleLine(1, 100, rule("missing")),
  contactEmail: emailSchema(),
  contactPhone: singleLine(1, 50, rule("missing")),
  maxParticipants: z.number().int(rule("notPositive")).positive(rule("notPositive")).optional().nullable(),
  // Team-Namen aus der optionalen Spalte "Teams"; leer = Auswahl beim Hochladen
  teams: z.array(z.string().max(100, rule("tooLong"))).max(50, rule("tooMany")).optional(),
}).refine(
  (data) => data.startTime < data.endTime,
  { message: rule("endBeforeStart"), path: ["endTime"] }
);

export const bulkCategorySchema = z.object({
  ids: z
    .array(z.string().max(40))
    .min(1, rule("required"))
    .max(1000, rule("tooMany")),
  category: z.enum(CATEGORY_VALUES, { error: rule("required") }),
});

export const districtUpdateSchema = z.object({
  id: z.string().min(1, rule("missing")),
  name: singleLine(2, 100),
  number: z.number().int(rule("notPositive")).positive(rule("notPositive")),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type UserInput = z.infer<typeof userSchema>;
export type TeamInput = z.infer<typeof teamSchema>;
export type ActionInput = z.infer<typeof actionSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ExcelRowInput = z.infer<typeof excelRowSchema>;
export type BulkCategoryInput = z.infer<typeof bulkCategorySchema>;
export type DistrictUpdateInput = z.infer<typeof districtUpdateSchema>;
